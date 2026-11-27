# **Objective: Agentic Office UI and Isometric Office Improvements**

## **Goal**

Improve the Agentic Office user interface, isometric office layout, furniture placement, sprite orientation, and agent behavior. Ensure the office environment is visually consistent, properly organized, and responsive to agent interactions.

Use a multi-agent approach for planning, exploration, coordination, and implementation.

## **Success Criteria**

- All glass walls are replaced with appropriately positioned half walls.
- The camera follows the selected agent, regardless of whether the agent is selected through the sidebar or directly within the office.
- All potted plants are removed from the office layout without deleting their assets.
- Every applicable sprite sheet supports all four isometric facing directions.
- Agents performing codebase exploration use a dedicated library room with appropriate reading behavior.
- Furniture placement, orientation, alignment, and spacing are consistent throughout all departments.
- Agents with multiple sub-agents can be expanded or collapsed within the sidebar.
- Five agents handle planning, exploration, and coordination, while 20 sub-agents handle implementation and code writing.

## **Constraints**

- Focus only on UI and office-related improvements.
- Do not delete existing potted plant assets when removing them from the office layout.
- Avoid random, inconsistent, or disorganized furniture placement across departments.
- Maintain proper isometric facing directions for all applicable assets and furniture.
- Ensure proper communication and coordination between agents and sub-agents.
- Avoid duplicated work, conflicting implementations, and overlapping file modifications.

## **Tasks**

### **1. Multi-Agent Planning and Execution**

#### **Planning, Exploration, and Coordination — 5 Agents**

Use five agents during the planning phase to collectively:

- Explore and understand the existing codebase.
- Inspect the current office layout, UI components, assets, and sprite sheets.
- Identify existing inconsistencies and affected components.
- Establish a structured implementation plan.
- Divide and delegate implementation tasks to the sub-agents.
- Coordinate dependencies and communication between sub-agents.
- Review and consolidate implementation results.

#### **Building and Implementation — 20 Sub-Agents**

Use 20 sub-agents to execute the implementation plan.

- Distribute implementation and code-writing responsibilities across the sub-agents.
- Assign clear, non-overlapping responsibilities.
- Ensure sub-agents communicate relevant findings, dependencies, and implementation changes.
- Coordinate shared components and files to prevent conflicts.
- Validate individual implementations before integrating them into the main application.

The five planning and coordination agents should oversee the implementation performed by the 20 sub-agents.

### **2. Office Walls and Partitions**

- Remove all existing glass walls.
- Replace them with half walls that complement the existing office layout and departmental boundaries.

### **3. Agent Selection and Camera Tracking**

- Implement camera-following behavior when an agent is selected through the Agents sidebar.
- Apply the same camera-following behavior when an agent is clicked directly within the isometric office.
- Ensure the camera continuously tracks the selected agent as it moves around the office.

### **4. Remove Potted Plants**

- Remove all potted plants currently placed throughout the office.
- Preserve their original assets and sprite sheets.

### **5. Sprite Sheets and Isometric Facing Directions**

Ensure every applicable sprite sheet contains all four isometric facing directions:


| Facing Direction | Abbreviation |
| ---------------- | ------------ |
| Northeast        | NE           |
| Southeast        | SE           |
| Southwest        | SW           |
| Northwest        | NW           |


- Review all existing sprite sheets for missing or incorrect orientations.
- Complete any missing directional sprite variants.
- Ensure furniture and other directional assets use the correct sprite variant according to their placement and facing direction.
- Maintain consistent isometric perspectives across all directional assets.

### **6. Library Department — Exploration**

Create a dedicated library room for agents performing codebase exploration.

When an agent enters the **Exploration** state, it should perform the following behavior:

1. Walk toward the library.
2. Approach the bookshelf.
3. Look for a book.
4. Proceed to a designated reading area.
5. Sit down and read the book while exploring the codebase.

Ensure that books, bookshelves, seating, and other library furniture are properly aligned and use the appropriate isometric facing directions.

### **7. Furniture Placement and Layout Consistency**

- Review furniture placement across every office department.
- Eliminate random or inconsistent furniture arrangements.
- Organize furniture according to each department's intended purpose.
- Ensure furniture orientation and positioning are visually consistent throughout the office.
- Maintain deliberate and structured furniture arrangements within each department.

### **8. Agents Sidebar — Collapsible Sub-Agents**

- Add an expand/collapse button to parent agents that have multiple sub-agents.
- Display sub-agents hierarchically under their respective parent agent.
- Allow users to expand or collapse the sub-agent list.

### **9. Furniture Spacing and Alignment**

- Review the spacing between all existing furniture and office assets.
- Correct furniture arrangements where assets are positioned too close to one another.
- Ensure adequate spacing between furniture, walls, and other surrounding assets.
- Maintain proper alignment according to the isometric grid.
- Maintain a clean, organized, and visually balanced office layout.

### **10. Final Integration and Validation**

- Have the five planning and coordination agents review the completed work of the 20 implementation sub-agents.
- Verify that all implementations integrate correctly without conflicts.
- Validate the updated office layout, sprite orientations, furniture spacing, agent animations, camera tracking, and sidebar interactions.
- Resolve any remaining visual inconsistencies or implementation issues before considering the task complete.