import test from "node:test";
import assert from "node:assert/strict";
import { AGAIN_MS, countSms, PER_PHONE, readPanelAnswer, readSmsAnswer, smsRefusal } from "../lib/sms-code.ts";

test("only an answer with a code or a real message id counts as sent", () => {
  assert.deepEqual(readSmsAnswer("otp", 200, '{"code":"48213","status":"ok"}'), { code: "48213", status: "ok" });
  assert.deepEqual(readSmsAnswer("otp", 200, '{"code":null,"status":"اعتبار کافی نیست"}'), { error: "اعتبار کافی نیست" });
  assert.deepEqual(readSmsAnswer("otp", 401, '{"code":"48213"}'), { error: "HTTP 401" });
  assert.deepEqual(readSmsAnswer("otp", 200, "<html>"), { error: "HTTP 200" });
  assert.deepEqual(readSmsAnswer("shared", 200, '{"recId":3741437414,"status":""}'), { status: "" });
  assert.deepEqual(readSmsAnswer("shared", 200, '{"recId":"3741437414"}'), { status: "" });
  assert.deepEqual(readSmsAnswer("shared", 200, '{"recId":-5,"status":"متن اشتباه"}'), { error: "متن اشتباه" });
  assert.deepEqual(readSmsAnswer("shared", 200, '{"recId":11}'), { error: "HTTP 200" });
});

test("limits: two minutes between codes, a number's day, the site's day", () => {
  const phone = "09120000000";
  let d = { day: "x", total: 0, phones: {} };
  let now = 1e12;
  assert.equal(smsRefusal(d, phone, 10, now), undefined);
  d = countSms(d, phone, now);
  assert.deepEqual(smsRefusal(d, phone, 10, now + 30_000), { why: "wait", wait: 90 });
  assert.equal(smsRefusal(d, "09121111111", 10, now), undefined);
  assert.deepEqual(smsRefusal(d, "09121111111", 1, now), { why: "day" });
  for (let i = 1; i < PER_PHONE; i++) d = countSms(d, phone, (now += AGAIN_MS));
  assert.deepEqual(smsRefusal(d, phone, 100, now + AGAIN_MS), { why: "phone" });
});

test("the panel's web service: only RetStatus 1 with a long id is sent", () => {
  assert.deepEqual(readPanelAnswer(200, '{"Value":"5084123456789012345","RetStatus":1,"StrRetStatus":"Ok"}'), { status: "" });
  for (const [body, says] of [
    ['{"Value":"0","RetStatus":0,"StrRetStatus":"UserNameAndPasswordFailed"}', /نام کاربری/],
    ['{"Value":"2","RetStatus":1,"StrRetStatus":"Ok"}', /اعتبار/],
    ['{"Value":"-110","RetStatus":35,"StrRetStatus":"InvalidData"}', /APIKey.*-110/],
    ['{"Value":"-4","RetStatus":35,"StrRetStatus":"InvalidData"}', /پترن.*تأیید نشده/],
    ['{"Value":"99","RetStatus":25}', /RetStatus 25، Value 99/],
    ["<html>", /HTTP 200/],
    ["null", /HTTP 200/],
  ]) assert.match(readPanelAnswer(200, body).error, says);
});
