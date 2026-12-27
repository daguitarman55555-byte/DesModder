# The 3D workshop

A mock-up: draw parts, cut them, open CAD files, put them together, run the machine and read its equation.
Everything here is written for it (the solid cutting, the file readers, the motion), except the drawing of
formulas (KaTeX).

Open `index.html` through any local server; `?demo=engine`, `cart`, `planets` or `walker` starts with an example.

## Making a part

- **Take one** from the tabs along the top: drag it onto the floor, or click it and then the place. Or type it in the
  search box: `gear 40 teeth 10 thick`. Every size can be changed afterwards.
- **Draw one**: rectangle, circle, lines, long hole or gear, then push it out or turn it round the dashed line.
  Click a flat face and draw on it to add or cut there. Repeat a step in a ring or a line, or mirror it.
- **Open a file**: STEP, STL, OBJ or 3MF, by the button or by dropping it on the page. STEP keeps its round and
  flat faces, so pins still find holes; the others are looked over for flat and round faces.
- **Cut one part out of another**, or make two one, with both chosen (Shift).

## Putting it together

Drag a part: a pin jumps into a hole of its size, flat faces lie flush, teeth mesh. What fits is joined. "Drill for
this pin" cuts the holes a pin needs. Opened assemblies get their joints from "Find the joints". A joint can have a
motor, a spring and friction.

## The recipe

A machine is text: parts as steps, joints as pairs. The Recipe tab copies it with a guide, so that an assistant can
write or change a machine, and takes the answer back.

## Motion

`motion.js`: welded parts are one body; the joints' tree is written in as many coordinates as it has ways to move,
and loops, gears and belts are held by Lagrange multipliers. Runge and Kutta's fourth order with a step that follows
its error; the floor pushes and rubs by impulses. The energy given, lost and left is summed and compared.

## The page

Laid out like the 2D builder: tabs of picture tiles (Draw, Parts, Machines, Joints, Materials, My parts, Examples),
one search box for parts, examples and typed parts, groups that fold when the window is narrow. _World_ holds gravity,
the floor and the background; _Show_ holds the cut, the grain and "only the chosen". `shelf.js` is the bar;
the backgrounds are the builder's own (`../mechanics-builder/backdrop.js`), painted round the camera.

## Checks

    node check-shape.mjs
    node check-files.mjs
    node check-motion.mjs
    node check-equations.mjs
    node check-shelf.cjs [address of docs/mockups]   (the page and its bar)
    node check-machine.mjs engine   # or cart, planets, walker

A film of a machine being made and run, with this folder's parent served:

    node record.cjs http://localhost:8850/ out.mp4 engine 9 [a CAD file]

## What it does not do yet

- Parts touch only the floor. Two parts that are not joined pass through each other.
- A large walking machine runs slower than life; the page then shows the speed it does reach.
- Real CAD files from many programs have not been tried, only files written for the checks.
