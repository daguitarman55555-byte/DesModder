import { liftWhole } from "./liftWhole";

const sum = (last: number, times: number) =>
  `var fn = (function(){"use strict"; var _1,_2,_3,_4;
if((1)>(${last})||!isFinite((${last})-(1))){
_4=(0);
}else{
_2=(0);
for(_1=(1);_1<=(${last});_1++) {
_3=_2+((${times})/(_1**2));
if (_1<(${last})) {
_2=_3;
} else {
_4=_3;
}
}
}
return _4;});`;

describe("whole numbers that change along a list", () => {
  test("are taken out after three texts, and the rest stay", () => {
    expect(liftWhole(sum(300, 1), 0)).toBeUndefined();
    expect(liftWhole(sum(301, 1), 0)).toBeUndefined();
    const third = liftWhole(sum(302, 1), 5)!;
    expect(third.numbers).toEqual([302]);
    expect(third.source).toContain("_1<=(_C[5]);");
    expect(third.source).toContain("if (_1<(_C[5]))");
    expect(third.source).toContain("((1)/(_1**2))");
    expect(liftWhole(sum(303, 1), 5)!.source).toBe(third.source);
  });
  test("two that stop agreeing become two", () => {
    for (const i of [401, 402, 403]) liftWhole(`for( (${i})+(${i})`, 0);
    expect(liftWhole("for( (404)+(404)", 0)!.numbers).toEqual([404]);
    const apart = liftWhole("for( (405)+(9)", 0)!;
    expect(apart.numbers).toEqual([405, 9]);
    expect(apart.source).toBe("for( (_C[0])+(_C[1])");
  });
  test("the first number of a loop stays", () => {
    for (const i of [1, 2, 3, 4])
      expect(liftWhole(`for(_1=(${i});`, 0)).toBeUndefined();
  });
});
