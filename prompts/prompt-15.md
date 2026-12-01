![](orca-paste-1796102648085-ca557bdc-d3a3-495f-aaa8-9fe66234b748.png)![](orca-paste-1796102652972-f7d664d3-137d-4dc7-ad25-41e3f24de6c0.png)

# **Objective: Fix Agent Sprite Seating and Rendering Order**

## **Goal**

Correct the agent sprite rendering and positioning when agents are seated on chairs or other seating furniture. Ensure that agents appear naturally seated, with proper sprite layering and alignment, regardless of the seating orientation.

## **Context**

The issue currently occurs in the default office layout, as shown in the attached reference images. Agent sprites are rendered in front of or above the chairs instead of being correctly layered behind the appropriate chair components, resulting in an unnatural seating appearance.

## **Tasks**

- Investigate the current sprite rendering order, depth sorting, and seating positioning.
- Correct the layering between agent sprites and seating furniture.
- Adjust agent sprite positioning to ensure proper alignment with the seating area.
- Apply the fix universally across all seating furniture, regardless of location or facing direction.

## **Success Criteria**

- Agent sprites appear naturally and correctly seated.
- Chair components properly occlude agent sprites where appropriate.
- Rendering order and seating alignment work consistently across all facing directions.
- The fix applies to every seating furniture type and location, not just the affected chairs in the default office.
- No incorrect sprite overlapping or layering occurs while agents are seated.