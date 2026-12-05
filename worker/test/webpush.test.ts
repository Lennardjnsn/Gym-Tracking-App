// Verifies encryption against the reference http_ece implementation, the VAPID JWT, and the schedule logic.
import assert from 'node:assert/strict'
import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto'
import { createRequire } from 'node:module'
import { b64uDecode, b64uEncode, encryptPayload, vapidJwt } from '../src/webpush.ts'
import { dueBetween, localTime } from '../src/schedule.ts'

const require = createRequire(import.meta.url)
const ece = require('http_ece')

// --- payload encryption: decrypt like a browser would ---
const ua = createECDH('prime256v1')
ua.generateKeys()
const auth = randomBytes(16)
const sub = { endpoint: 'https://push.example.com/abc', keys: { p256dh: b64uEncode(ua.getPublicKey()), auth: b64uEncode(auth) } }
const msg = JSON.stringify({ kind: 'training', text: 'Hallo Ümlaut 💪' })
const body = await encryptPayload(sub, new TextEncoder().encode(msg))
const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, dh: undefined, authSecret: auth })
assert.equal(plain.toString('utf8'), msg)
console.log('✓ aes128gcm payload decrypts with reference implementation')

// --- VAPID JWT ---
const vk = createECDH('prime256v1')
vk.generateKeys()
const vapid = { publicKey: b64uEncode(vk.getPublicKey()), privateKey: b64uEncode(vk.getPrivateKey()), subject: 'https://example.com' }
const jwt = await vapidJwt('https://web.push.apple.com/QX/abc', vapid, 1_000_000)
const [h, c, s] = jwt.split('.')
const claims = JSON.parse(new TextDecoder().decode(b64uDecode(c)))
assert.equal(claims.aud, 'https://web.push.apple.com')
assert.equal(claims.exp, 1_000_000 + 12 * 3600)
const pub = vk.getPublicKey()
const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64uEncode(pub.subarray(1, 33)), y: b64uEncode(pub.subarray(33)) }, format: 'jwk' })
assert.ok(verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(b64uDecode(s))))
console.log('✓ VAPID JWT is a valid ES256 signature')

// --- schedule ---
const tz = 'Europe/Berlin'
// Mon 2026-12-07 18:00 Berlin = 17:00 UTC
const t = Date.UTC(2026, 11, 7, 17, 0)
assert.deepEqual(localTime(t, tz), { weekday: 0, minute: 18 * 60 })
const r = { trainingDays: [0, 2], trainingTime: '18:00', meals: { lunch: '12:30' }, weighIn: '07:00', proteinCheck: '20:30' }
assert.deepEqual(dueBetween(r, tz, t - 5 * 60000, t), [{ kind: 'training' }])
assert.deepEqual(dueBetween(r, tz, t, t + 5 * 60000), [])
assert.deepEqual(dueBetween(r, tz, t - 5 * 60000 + 86400000, t + 86400000), []) // Tuesday: no training
assert.deepEqual(dueBetween(r, tz, Date.UTC(2026, 11, 7, 11, 25), Date.UTC(2026, 11, 7, 11, 30)), [{ kind: 'meal', meal: 'lunch' }])
// summer time: 2027-07-05 Mon 07:00 Berlin = 05:00 UTC
assert.deepEqual(dueBetween(r, tz, Date.UTC(2027, 6, 5, 4, 55), Date.UTC(2027, 6, 5, 5, 0)), [{ kind: 'weigh' }])
// across midnight: reminder at 00:00 on Wednesday
const mid = { ...r, trainingTime: '00:00' }
assert.deepEqual(dueBetween(mid, tz, Date.UTC(2026, 11, 8, 22, 57), Date.UTC(2026, 11, 8, 23, 2)), [{ kind: 'training' }])
console.log('✓ schedule (time zones, summer time, midnight)')
