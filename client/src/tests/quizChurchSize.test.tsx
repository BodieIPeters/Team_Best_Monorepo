// Tests for the church size question on the preference quiz. Sizes in the sample
// data: Small = Madison Square, Mayflower. Medium = Cathedral, Crossroads.
// Large = Calvary, Ada Bible.
import { describe, test, expect, jest, beforeEach } from "@jest/globals";
import React from "react";
import { render, fireEvent, act } from "@testing-library/react-native";
import HomeScreen from "../app/index";
import { getChurches } from "../api/churches";
import { Church, MOCK_CHURCHES } from "../constants/mockChurches";
import { NO_PREFERENCE, QUIZ_QUESTIONS, QuizAnswers } from "../constants/quizQuestions";
import { recommendChurches } from "../utils/recommendChurches";
import { describePreferences } from "../utils/accountInfo";

// Stand in for the server: getChurches resolves with the mock data instead of calling fetch.
jest.mock("../api/churches", () => ({ getChurches: jest.fn() }));

beforeEach(() => {
  jest.mocked(getChurches).mockResolvedValue(MOCK_CHURCHES);
});

// Answers that only care about size, so each test can focus on that one question.
const onlySize = (size: string): QuizAnswers => ({
  denomination: NO_PREFERENCE,
  worshipStyle: NO_PREFERENCE,
  maxDistance: NO_PREFERENCE,
  size,
});

const names = (churches: Church[]) => churches.map((church) => church.name);

describe("Church size question", () => {
  const sizeQuestion = QUIZ_QUESTIONS.find((question) => question.id === "size");

  test("given the quiz, then it asks about church size last", () => {
    expect(sizeQuestion).toBeDefined();
    expect(QUIZ_QUESTIONS[QUIZ_QUESTIONS.length - 1].id).toBe("size");
  });

  test("given the size question, then it offers Small, Medium, Large and No preference", () => {
    expect(sizeQuestion?.options.map((option) => option.value)).toEqual([
      "Small",
      "Medium",
      "Large",
      NO_PREFERENCE,
    ]);
  });

  test("given the size options, then each one matches a size used in the church data", () => {
    const dataSizes = new Set(MOCK_CHURCHES.map((church) => church.size));
    sizeQuestion?.options
      .filter((option) => option.value !== NO_PREFERENCE)
      .forEach((option) => expect(dataSizes.has(option.value as Church["size"])).toBe(true));
  });
});

describe("recommendChurches with church size", () => {
  test("given Small, then only small churches are recommended", () => {
    const result = recommendChurches(MOCK_CHURCHES, onlySize("Small"));
    expect(result.exactMatch).toBe(true);
    expect(names(result.churches)).toEqual(["Madison Square Church", "Mayflower Congregational Church"]);
  });

  test("given Medium, then only medium churches are recommended", () => {
    const result = recommendChurches(MOCK_CHURCHES, onlySize("Medium"));
    expect(names(result.churches)).toEqual(["Cathedral of St. Andrew", "Crossroads Bible Church"]);
  });

  test("given Large, then only large churches are recommended", () => {
    const result = recommendChurches(MOCK_CHURCHES, onlySize("Large"));
    expect(names(result.churches)).toEqual(["Calvary Church", "Ada Bible Church (East Paris)"]);
  });

  test("given No preference for size, then size doesn't exclude any church", () => {
    const result = recommendChurches(MOCK_CHURCHES, onlySize(NO_PREFERENCE));
    expect(result.exactMatch).toBe(true);
    expect(result.churches).toHaveLength(MOCK_CHURCHES.length);
  });

  test("given answers saved before the size question existed, then size is ignored", () => {
    const oldAnswers = {
      denomination: NO_PREFERENCE,
      worshipStyle: NO_PREFERENCE,
      maxDistance: NO_PREFERENCE,
    } as QuizAnswers;
    expect(recommendChurches(MOCK_CHURCHES, oldAnswers).churches).toHaveLength(MOCK_CHURCHES.length);
  });

  test("given size and another answer, then a church must match both", () => {
    const result = recommendChurches(MOCK_CHURCHES, {
      ...onlySize("Large"),
      maxDistance: "3",
    });
    // Calvary (5.1 mi) and Ada Bible (6.2 mi) are large but too far, so nothing
    // fits both; the closest matches are the large churches and the nearby ones.
    expect(result.exactMatch).toBe(false);
  });

  test("given Nondenominational and Large, then both nondenominational large churches match", () => {
    const result = recommendChurches(MOCK_CHURCHES, {
      ...onlySize("Large"),
      denomination: "Nondenominational",
    });
    expect(result.exactMatch).toBe(true);
    expect(names(result.churches)).toEqual(["Calvary Church", "Ada Bible Church (East Paris)"]);
  });

  test("given a church with no size on file, when a size is picked, then it is not an exact match", () => {
    const noSize = { ...MOCK_CHURCHES[0], id: "50", size: null } as unknown as Church;
    const result = recommendChurches([noSize, ...MOCK_CHURCHES], onlySize("Medium"));
    expect(result.churches).not.toContain(noSize);
  });
});

describe("Church size on the account page", () => {
  test("given a size answer, when described, then it shows as Church size", () => {
    const rows = describePreferences(onlySize("Large"));
    expect(rows[rows.length - 1]).toEqual({ label: "Church size", value: "Large" });
  });
});

// Renders the app and signs in, which lands on the quiz.
const signIn = async () => {
  const utils = render(<HomeScreen />);
  await act(async () => {}); // flush the resolved getChurches promise
  fireEvent.press(utils.getByTestId("btn-continue"));
  fireEvent.changeText(utils.getByPlaceholderText("Username"), "SizeQuizUser");
  fireEvent.press(utils.getByTestId("btn-auth"));
  return utils;
};

describe("Church size in the quiz flow", () => {
  test("given the quiz, when it opens, then the size question is shown", async () => {
    const { getByText, getByTestId } = await signIn();
    expect(getByText(/What size church do you prefer\?/)).toBeTruthy();
    expect(getByTestId("option-size-Small")).toBeTruthy();
    expect(getByTestId("option-size-Large")).toBeTruthy();
  });

  test("given Small with no other preferences, when submitted, then only small churches are recommended", async () => {
    const utils = await signIn();
    fireEvent.press(utils.getByTestId(`option-denomination-${NO_PREFERENCE}`));
    fireEvent.press(utils.getByTestId(`option-worshipStyle-${NO_PREFERENCE}`));
    fireEvent.press(utils.getByTestId(`option-maxDistance-${NO_PREFERENCE}`));
    fireEvent.press(utils.getByTestId("option-size-Small"));
    fireEvent.press(utils.getByTestId("btn-submit-quiz"));

    expect(utils.getByText("Madison Square Church")).toBeTruthy();
    expect(utils.getByText("Mayflower Congregational Church")).toBeTruthy();
    expect(utils.queryByText("Calvary Church")).toBeNull();
    expect(utils.queryByText("Cathedral of St. Andrew")).toBeNull();
  });

  test("given the first three answers only, then Submit stays disabled until size is picked", async () => {
    const utils = await signIn();
    fireEvent.press(utils.getByTestId("option-denomination-Catholic"));
    fireEvent.press(utils.getByTestId("option-worshipStyle-Liturgical"));
    fireEvent.press(utils.getByTestId("option-maxDistance-5"));
    fireEvent.press(utils.getByTestId("btn-submit-quiz"));
    expect(utils.queryByText("Your Recommendations")).toBeNull();

    fireEvent.press(utils.getByTestId("option-size-Medium"));
    fireEvent.press(utils.getByTestId("btn-submit-quiz"));
    expect(utils.getByText("Your Recommendations")).toBeTruthy();
  });
});
