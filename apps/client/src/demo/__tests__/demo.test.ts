import { demoAnswer } from "../demo";

describe("demoAnswer", () => {
  it("answers the session check with the demonstrated interface", () => {
    const answer = demoAnswer("teacher", "/v1/identity/session", "GET");
    expect(answer).toMatchObject({ body: { role: "teacher", roles: ["teacher"] } });
  });

  it("refuses every change", () => {
    for (const method of ["POST", "PUT", "DELETE"]) {
      expect(demoAnswer("owner", "/v1/teaching/assignments", method)).toEqual({ refused: true });
    }
  });

  it("lets sign-out through, ending the demo", () => {
    expect(demoAnswer("owner", "/v1/identity/sign-out", "POST")).toEqual({ body: undefined });
  });

  it("limits the supervisor to their demo scope, but not the owner", () => {
    const owner = demoAnswer("owner", "/v1/teaching/assignments", "GET") as {
      body: { offeringIds: string[] | null };
    };
    const supervisor = demoAnswer("supervisor", "/v1/teaching/assignments", "GET") as {
      body: { offeringIds: string[] | null };
    };
    expect(owner.body.offeringIds).toBeNull();
    expect(supervisor.body.offeringIds?.length).toBeGreaterThan(0);
  });

  it("gives the teacher a course with its place in the plan", () => {
    const answer = demoAnswer("teacher", "/v1/teaching/mine?x=1", "GET") as {
      body: { subjectName: string; stageName: string }[];
    };
    expect(answer.body[0]?.subjectName).not.toBe("");
    expect(answer.body[0]?.stageName).not.toBe("");
  });
});
