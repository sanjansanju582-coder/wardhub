import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  classifyInbound,
  extractComplaintId,
  nextAction,
  stateAfterAction,
  bumpCounter,
  type FlowCounters,
} from '../lib/flow'
import { formatIndianPhone, toWaDigits, waLink, formatISTCompact, buildComplaintText, buildPhoneMessage } from '../lib/format'

test('extracts CLEARIT request numbers', () => {
  assert.equal(extractComplaintId('Your complaint has been registered. Request No: PSA-2026-00236'), 'PSA-2026-00236')
  assert.equal(extractComplaintId('PSA-2026-00236'), 'PSA-2026-00236')
})

test('extracts labelled complaint ids', () => {
  assert.equal(extractComplaintId('Complaint number: 12345678'), '12345678')
  assert.equal(extractComplaintId('Your complaint id is BBMP7788'), 'BBMP7788')
  assert.equal(extractComplaintId('Reference No. - WH99881'), 'WH99881')
  assert.equal(extractComplaintId('Registered with number 987654321'), '987654321')
})

test('does not invent ids', () => {
  assert.equal(extractComplaintId('Hello, please share the photo of garbage'), null)
  assert.equal(extractComplaintId(''), null)
})

test('classifies photo requests', () => {
  assert.equal(classifyInbound('Hi! Please upload a photo of the garbage.').intent, 'wants_photo')
  assert.equal(classifyInbound('Kindly send the picture of the garbage dump').intent, 'wants_photo')
  assert.equal(classifyInbound('Photo please').intent, 'wants_photo')
})

test('classifies location requests, even after thanking for the photo', () => {
  assert.equal(classifyInbound('Thank you for the photo. Now please share the location.').intent, 'wants_location')
  assert.equal(classifyInbound('Please share the location of the garbage').intent, 'wants_location')
  assert.equal(classifyInbound('Send location').intent, 'wants_location')
  assert.equal(classifyInbound('Your location?').intent, 'wants_location')
})

test('classifies phone requests', () => {
  assert.equal(classifyInbound('Please share your phone number').intent, 'wants_phone')
  assert.equal(classifyInbound("What's your mobile number?").intent, 'wants_phone')
  assert.equal(classifyInbound('Enter your 10 digit mobile number').intent, 'wants_phone')
  assert.equal(classifyInbound('Your contact number?').intent, 'wants_phone')
})

test('location+phone in one message picks whichever comes first', () => {
  const c1 = classifyInbound('Please share location and phone number')
  assert.equal(c1.intent, 'wants_location')
  assert.deepEqual(c1.intents, ['wants_location', 'wants_phone'])
  const c2 = classifyInbound('Please share your mobile number and location')
  assert.equal(c2.intent, 'wants_phone')
})

test('classifies registration confirmations', () => {
  const c = classifyInbound('Thank you. Your complaint has been registered. Complaint number: PSA-2026-00236')
  assert.equal(c.intent, 'complaint_filed')
  assert.equal(c.complaintId, 'PSA-2026-00236')
  assert.equal(classifyInbound('Your complaint has been registered successfully').intent, 'complaint_filed')
})

test('classifies acks and greetings as wait, unknown for gibberish', () => {
  assert.equal(classifyInbound('Thank you for contacting BBMP').intent, 'ack')
  assert.equal(classifyInbound('Hello! Welcome to BBMP Sahaaya').intent, 'greeting')
  assert.equal(classifyInbound('Please select an option from the menu below').intent, 'unknown')
  assert.equal(classifyInbound('').intent, 'unknown')
})

const C: FlowCounters = { photo: 0, location: 0, phone: 0 }

test('happy path: Hi -> photo -> location -> phone -> registered with id', () => {
  // press 1: bot asks photo
  let a = nextAction('starting', classifyInbound('Please upload a photo of the garbage'), C)
  assert.equal(a.type, 'send_image')
  let s = stateAfterAction('starting', a)
  assert.equal(s, 'photo_sent')
  // bot asks location
  a = nextAction(s, classifyInbound('Thank you. Please share the location.'), C)
  assert.equal(a.type, 'send_location')
  s = stateAfterAction(s, a)
  assert.equal(s, 'location_sent')
  // bot asks phone
  a = nextAction(s, classifyInbound('Please share your mobile number'), C)
  assert.equal(a.type, 'send_phone')
  s = stateAfterAction(s, a)
  assert.equal(s, 'phone_sent')
  // bot confirms with id
  a = nextAction(s, classifyInbound('Your complaint has been registered. Complaint No: PSA-2026-00077'), C)
  assert.equal(a.type, 'done')
  assert.equal(a.type === 'done' && a.complaintId, 'PSA-2026-00077')
  assert.equal(stateAfterAction(s, a), 'done')
})

test('bot confirming registration without an id still completes', () => {
  const a = nextAction('phone_sent', classifyInbound('Your complaint has been registered'), C)
  assert.equal(a.type, 'done')
  assert.equal(a.type === 'done' && a.complaintId, null)
})

test('bot asking location before photo: sends photo first', () => {
  const a = nextAction('starting', classifyInbound('Please share the location'), C)
  assert.equal(a.type, 'send_image')
})

test('unexpected bot reply goes to handoff', () => {
  const a = nextAction('starting', classifyInbound('Please select an option from the menu: 1. Garbage 2. Drain'), C)
  assert.equal(a.type, 'handoff')
  assert.equal(stateAfterAction('starting', a), 'stuck')
})

test('greeting/ack keeps waiting', () => {
  assert.deepEqual(nextAction('starting', classifyInbound('Welcome to BBMP'), C), { type: 'wait' })
  assert.deepEqual(nextAction('photo_sent', classifyInbound('Thank you'), C), { type: 'wait' })
})

test('photo asked again after already sent: resend capped', () => {
  let a = nextAction('photo_sent', classifyInbound('Please upload the photo'), { photo: 0, location: 0, phone: 0 })
  assert.equal(a.type, 'send_image')
  a = nextAction('photo_sent', classifyInbound('Please upload the photo'), { photo: 2, location: 0, phone: 0 })
  assert.equal(a.type, 'handoff')
})

test('resend counters only increment when state already implies sent', () => {
  assert.deepEqual(bumpCounter(C, 'starting', { type: 'send_image' }), C)
  assert.equal(bumpCounter(C, 'photo_sent', { type: 'send_image' }).photo, 1)
  assert.equal(bumpCounter(C, 'location_sent', { type: 'send_location' }).location, 1)
  assert.equal(bumpCounter(C, 'phone_sent', { type: 'send_phone' }).phone, 1)
  assert.equal(bumpCounter(C, 'location_sent', { type: 'send_phone' }).phone, 0)
})

test('complaint id in first greeting does not shortcut the flow', () => {
  const a = nextAction('starting', { intent: 'wants_photo', intents: ['wants_photo'], complaintId: 'PSA-2026-00001' }, C)
  assert.equal(a.type, 'send_image')
})

test('terminal states ignore inbound', () => {
  assert.deepEqual(nextAction('done', classifyInbound('Please share location'), C), { type: 'wait' })
  assert.deepEqual(nextAction('stuck', classifyInbound('Please share location'), C), { type: 'wait' })
})

test('phone formatting helpers', () => {
  assert.equal(formatIndianPhone('9876543210'), '+91 98765 43210')
  assert.equal(formatIndianPhone('+91 98765 43210'), '+91 98765 43210')
  assert.equal(formatIndianPhone('09876543210'), '+91 98765 43210')
  assert.equal(formatIndianPhone(''), '')
  assert.equal(toWaDigits('9876543210'), '919876543210')
  assert.equal(toWaDigits('+91 98765 43210'), '919876543210')
  assert.equal(toWaDigits('091 98765 43210'), '919876543210')
  assert.ok(waLink('919448197197', 'Hello Ward 41').startsWith('https://wa.me/919448197197?text='))
})

test('IST stamp format is stable', () => {
  // 2026-12-25T10:35:00Z = 16:05 IST
  assert.equal(formatISTCompact(new Date('2026-12-25T10:35:00Z')), '25-12-2026 16:05 IST')
})

test('complaint text includes essentials', () => {
  const t = buildComplaintText({
    category: 'overflowing_bin',
    description: 'Bin not cleared for 3 days',
    landmark: 'Near Gandhi Bazaar',
    address: 'Gandhi Bazaar, Basavanagudi',
    lat: 12.9433,
    lng: 77.5738,
    reporterPhone: '9876543210',
  })
  assert.match(t, /Ward 41/)
  assert.match(t, /Overflowing bin \/ bulk garbage/)
  assert.match(t, /Bin not cleared for 3 days/)
  assert.match(t, /12\.94330, 77\.57380/)
  assert.match(t, /9876543210/)
})

test('phone message starts with the phone number', () => {
  const t = buildPhoneMessage({
    id: 'WH-ABC123',
    category: 'blackspot',
    description: 'Open dumping near park',
    landmark: 'Park gate',
    address: null,
    reporter_name: 'Test',
    reporter_phone: '9876543210',
  })
  assert.ok(t.startsWith('+91 98765 43210'))
  assert.match(t, /WH-ABC123/)
})
