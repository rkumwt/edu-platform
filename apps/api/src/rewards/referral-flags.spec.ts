import { normalizeEmail, referralFlags } from "./referral-flags.js";

describe("normalizeEmail", () => {
  it("strips gmail dots and +tags", () => {
    expect(normalizeEmail("Ra.Jesh+ref@GoogleMail.com")).toBe("rajesh@gmail.com");
    expect(normalizeEmail("a.b+x@example.com")).toBe("a.b@example.com");
  });
});

describe("referralFlags", () => {
  const base = {
    refereeEmail: "new@example.com",
    referrerEmail: "old@example.com",
    signupIp: "1.2.3.4",
    signupUserAgent: "UA",
    referrerSessions: [],
    recentSignupsSameIp: 0,
  };

  it("is clean for an unrelated signup", () => {
    expect(referralFlags(base)).toEqual([]);
  });

  it("flags look-alike emails", () => {
    expect(
      referralFlags({ ...base, refereeEmail: "o.l.d+2@gmail.com", referrerEmail: "old@gmail.com" }),
    ).toEqual(["similar_email"]);
  });

  it("flags the referrer's IP, and their device when the browser matches too", () => {
    expect(
      referralFlags({ ...base, referrerSessions: [{ ip: "1.2.3.4", userAgent: "other" }] }),
    ).toEqual(["same_ip_as_referrer"]);
    expect(
      referralFlags({ ...base, referrerSessions: [{ ip: "1.2.3.4", userAgent: "UA" }] }),
    ).toEqual(["same_ip_as_referrer", "same_device_as_referrer"]);
  });

  it("flags many referral signups from one IP", () => {
    expect(referralFlags({ ...base, recentSignupsSameIp: 1 })).toEqual([]);
    expect(referralFlags({ ...base, recentSignupsSameIp: 2 })).toEqual(["many_signups_same_ip"]);
  });

  it("ignores IP rules when the IP is unknown", () => {
    expect(
      referralFlags({
        ...base,
        signupIp: null,
        recentSignupsSameIp: 9,
        referrerSessions: [{ ip: null, userAgent: "UA" }],
      }),
    ).toEqual([]);
  });
});
