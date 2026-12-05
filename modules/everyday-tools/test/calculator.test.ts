import { describe, expect, it } from "vitest";
import { CalcError, evaluate, formatResult, gamma, type EvalContext } from "../src/calculator/engine";

const deg: EvalContext = { angle: "deg" };
const rad: EvalContext = { angle: "rad" };
const show = (s: string, ctx = deg) => formatResult(evaluate(s, ctx));
const err = (s: string, ctx = deg) => {
  try {
    evaluate(s, ctx);
  } catch (e) {
    expect(e).toBeInstanceOf(CalcError);
    return (e as Error).message;
  }
  throw new Error(`expected an error for ${s}`);
};

describe("calculator: arithmetic and precedence", () => {
  it.each([
    ["1+2*3", "7"],
    ["(1+2)*3", "9"],
    ["10/4", "2.5"],
    ["2^3^2", "512"],
    ["-2^2", "-4"],
    ["(-2)^2", "4"],
    ["2^-1", "0.5"],
    ["0.1+0.2", "0.3"],
    ["5!", "120"],
    ["3!!", "720"],
    ["50%", "0.5"],
    ["200*15%", "30"],
    ["1.5e3", "1500"],
    ["2E-3", "0.002"],
    ["7 - -3", "10"],
    ["2×3÷4−1", "0.5"],
  ])("%s = %s", (input, out) => expect(show(input)).toBe(out));

  it("supports implicit multiplication", () => {
    expect(show("2pi", rad)).toBe(show("2*pi", rad));
    expect(show("3(4+1)")).toBe("15");
    expect(show("(2)(3)")).toBe("6");
    expect(show("2sqrt(9)")).toBe("6");
    expect(show("2e")).toBe(formatResult(2 * Math.E));
  });

  it("accepts √ and π symbols", () => {
    expect(show("√16")).toBe("4");
    expect(show("√(16)+1")).toBe("5");
    expect(show("π", rad)).toBe("3.14159265359");
  });
});

describe("calculator: functions", () => {
  it("handles trigonometry in degrees with exact zeros", () => {
    expect(show("sin(30)")).toBe("0.5");
    expect(show("cos(60)")).toBe("0.5");
    expect(show("sin(180)")).toBe("0");
    expect(show("cos(90)")).toBe("0");
    expect(show("tan(45)")).toBe("1");
    expect(show("asin(1)")).toBe("90");
    expect(err("tan(90)")).toMatch(/undefined/);
  });

  it("handles trigonometry in radians", () => {
    expect(show("sin(pi)", rad)).toBe("0");
    expect(show("cos(pi/2)", rad)).toBe("0");
    expect(show("sin(pi/6)", rad)).toBe("0.5");
    expect(err("tan(pi/2)", rad)).toMatch(/undefined/);
    expect(show("atan(1)*4", rad)).toBe("3.14159265359");
  });

  it("handles logs, roots and rounding", () => {
    expect(show("log(1000)")).toBe("3");
    expect(show("log(8, 2)")).toBe("3");
    expect(show("ln(e)")).toBe("1");
    expect(show("log2(1024)")).toBe("10");
    expect(show("cbrt(-27)")).toBe("-3");
    expect(show("root(-32, 5)")).toBe("-2");
    expect(show("round(2.345, 2)")).toBe("2.35");
    expect(show("abs(-4)")).toBe("4");
  });

  it("handles combinatorics and integer functions", () => {
    expect(show("nCr(5,2)")).toBe("10");
    expect(show("nPr(5,2)")).toBe("20");
    expect(show("nCr(52,5)")).toBe("2598960");
    expect(show("mod(-7,3)")).toBe("2");
    expect(show("gcd(12,18)")).toBe("6");
    expect(show("lcm(4,6)")).toBe("12");
    expect(show("max(1,9,3)")).toBe("9");
    expect(show("hypot(3,4)")).toBe("5");
  });

  it("extends factorial to non-integers with gamma", () => {
    expect(show("0.5!")).toBe(formatResult(Math.sqrt(Math.PI) / 2));
    expect(gamma(5)).toBeCloseTo(24, 10);
    expect(show("170!")).toBe("7.25741561531e+306");
  });

  it("uses the previous answer", () => {
    expect(show("ans*2", { angle: "deg", ans: 21 })).toBe("42");
    expect(err("ans+1")).toMatch(/no previous answer/);
  });
});

describe("calculator: errors are explained, never silent", () => {
  it.each([
    ["1/0", /Division by zero/],
    ["0^-1", /Division by zero/],
    ["mod(1,0)", /Division by zero/],
    ["sqrt(-1)", /undefined/],
    ["ln(0)", /too large/],
    ["asin(2)", /undefined/],
    ["(-3)!", /negative integers/],
    ["171!", /too large/],
    ["(1+2", /Missing closing bracket/],
    ["1+2)", /Unmatched closing bracket/],
    ["()", /Empty brackets/],
    ["2 3", /Missing operator/],
    ["1+", /ends too early/],
    ["", /Enter an expression/],
    ["foo(2)", /Unknown name "foo"/],
    ["nCr(2)", /takes 2 arguments/],
    ["nCr(2.5,1)", /whole numbers/],
    ["1..2", /Invalid number|one decimal point/],
    ["2 $ 3", /Unexpected character/],
    ["alert(1)", /Unknown name "alert"/],
  ])("%s", (input, msg) => expect(err(input)).toMatch(msg));

  it("rejects absurdly long input", () => {
    expect(err("1+".repeat(1001) + "1")).toMatch(/too long/);
  });
});

describe("formatResult", () => {
  it("uses exponents for very large and very small numbers", () => {
    expect(formatResult(1e20)).toBe("1e+20");
    expect(formatResult(1.23456e-12)).toBe("1.23456e-12");
    expect(formatResult(123456789012)).toBe("123456789012");
  });
  it("never shows negative zero", () => {
    expect(formatResult(evaluate("-0"))).toBe("0");
  });
});
