import { internationalPhone, isBirthDate, type RegisterForm, validate } from "../form";

const valid: RegisterForm = {
  fullName: "عبد الله أحمد",
  birthDate: "2005-03-14",
  gender: "male",
  nationality: "اليمن",
  dial: "+967",
  phone: "0771 234 567",
  email: "student@example.org",
  password: "a-long-secret",
};

describe("register form", () => {
  it("accepts real dates between 1900 and today only", () => {
    const today = new Date("2026-12-11T00:00:00.000Z");
    expect(isBirthDate("2005-03-14", today)).toBe(true);
    expect(isBirthDate("2005-02-30", today)).toBe(false);
    expect(isBirthDate("1899-12-31", today)).toBe(false);
    expect(isBirthDate("2027-01-01", today)).toBe(false);
    expect(isBirthDate("14/03/2005", today)).toBe(false);
  });

  it("joins the calling code and the digits without a leading zero", () => {
    expect(internationalPhone("+967", "0771 234 567")).toBe("+967771234567");
    expect(internationalPhone("+966", "5-12-345-678")).toBe("+966512345678");
  });

  it("finds no mistake in a complete form", () => {
    expect(validate(valid, true)).toEqual({});
  });

  it("names every missing or wrong field at once", () => {
    const errors = validate(
      { ...valid, fullName: " ", birthDate: "", gender: null, nationality: null, phone: "12" },
      false,
    );
    expect(Object.keys(errors).sort()).toEqual(
      ["birthDate", "fullName", "gender", "nationality", "phone"].sort(),
    );
  });

  it("checks the email and password only for the email method", () => {
    const form = { ...valid, email: "not-an-email", password: "short" };
    expect(validate(form, false)).toEqual({});
    expect(Object.keys(validate(form, true)).sort()).toEqual(["email", "password"]);
  });
});
