import { parsePlan, stageCounts } from "../plan";

const term = (id: string, subjectIds: string[]) => ({
  id,
  yearId: "y",
  name: `t-${id}`,
  position: 0,
  note: null,
  offerings: subjectIds.map((subjectId, position) => ({
    id: `o-${id}-${subjectId}`,
    termId: id,
    subjectId,
    position,
    note: null,
  })),
});

const valid = {
  stages: [
    {
      id: "s1",
      name: "s",
      position: 0,
      note: "n",
      years: [
        { id: "y1", stageId: "s1", name: "y", position: 0, note: null, terms: [term("a", ["x"])] },
        {
          id: "y2",
          stageId: "s1",
          name: "y",
          position: 1,
          note: null,
          terms: [term("b", ["x", "z"]), term("c", [])],
        },
      ],
    },
  ],
  departments: [
    {
      id: "d1",
      name: "d",
      position: 0,
      note: null,
      subjects: [
        { id: "x", departmentId: "d1", name: "x", position: 0, note: null, books: [] },
        {
          id: "z",
          departmentId: "d1",
          name: "z",
          position: 1,
          note: null,
          books: [{ id: "b", subjectId: "z", name: "b", position: 0, note: null }],
        },
      ],
    },
  ],
};

describe("parsePlan (P03-01)", () => {
  it("reads a plan as the API returns it", () => {
    const plan = parsePlan(valid);
    expect(plan?.stages[0]?.note).toBe("n");
    expect(plan?.departments[0]?.subjects[1]?.books[0]?.name).toBe("b");
  });

  it("reads an empty plan", () => {
    expect(parsePlan({ stages: [], departments: [] })).toEqual({ stages: [], departments: [] });
  });

  it.each([
    ["no body", undefined],
    ["a page instead of JSON", "<html>"],
    ["no departments", { stages: [] }],
    ["a stage without a name", { stages: [{ id: "s", position: 0, years: [] }], departments: [] }],
    [
      "a year without terms",
      {
        stages: [{ id: "s", name: "s", position: 0, years: [{ id: "y", name: "y", position: 0 }] }],
        departments: [],
      },
    ],
  ])("refuses %s", (_label, value) => {
    expect(parsePlan(value)).toBeNull();
  });

  it("counts only what the plan holds", () => {
    const stage = parsePlan(valid)?.stages[0];
    expect(stage === undefined ? null : stageCounts(stage)).toEqual({
      years: 2,
      terms: 3,
      subjects: 2,
    });
  });
});
