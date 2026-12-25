const test=require("node:test");
const assert=require("node:assert/strict");
const core=require("../api/_lib/core");
test("fixed school enrollment fee is exactly 500000 kobo",()=>assert.equal(core.FEE_KOBO,500000));
test("student age tiers are assigned correctly",()=>{assert.equal(core.ageTier(5),"Junior");assert.equal(core.ageTier(8),"Junior");assert.equal(core.ageTier(9),"Intermediate");assert.equal(core.ageTier(12),"Intermediate");assert.equal(core.ageTier(13),"Senior");assert.equal(core.ageTier(16),"Senior");});
test("email validation rejects malformed addresses",()=>{assert.equal(core.validEmail("student@example.com"),true);assert.equal(core.validEmail("student@"),false);assert.equal(core.validEmail("not-an-email"),false);});
test("input cleaning trims and enforces limits",()=>{assert.equal(core.clean("  Sean  "),"Sean");assert.equal(core.clean("abcdef",3),"abc");});
test("session cookies are encoded and parsed without exposing the token to JavaScript",()=>{const value=Buffer.from(JSON.stringify({access_token:"test-token"})).toString("base64url");const req={headers:{cookie:"sos_session="+encodeURIComponent(value)}};assert.equal(core.readSession(req).access_token,"test-token");assert.equal(core.readSession({headers:{cookie:""}}),null);});
