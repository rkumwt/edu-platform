import { profileCompletion } from "./profile-completion.js";

const empty = {
  fullName: null,
  username: null,
  avatarKey: null,
  bio: null,
  phone: null,
  qualification: null,
  district: null,
  city: null,
  targetExamCount: 0,
  emailVerified: false,
};

describe("profileCompletion", () => {
  it("is 0 for an empty profile and 100 for a full one", () => {
    expect(profileCompletion(empty)).toBe(0);
    expect(
      profileCompletion({
        fullName: "Asha",
        username: "asha1234",
        avatarKey: "public/a.webp",
        bio: "Hi",
        phone: "+919829012345",
        qualification: "B.Tech",
        district: "jaipur",
        city: "Jaipur",
        targetExamCount: 2,
        emailVerified: true,
      }),
    ).toBe(100);
  });

  it("weights items equally and ignores whitespace-only text", () => {
    expect(profileCompletion({ ...empty, fullName: "Asha", username: "asha1234" })).toBe(20);
    expect(profileCompletion({ ...empty, bio: "   " })).toBe(0);
  });
});
