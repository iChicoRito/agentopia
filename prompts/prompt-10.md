# **Objective: Enhance Office Creation, Sandbox Interactions, and UI/UX**

## **Goal**

Improve Agentopia's office creation and sandbox experience by enhancing office management, visual design, interactive feedback, and background customization. Ensure a polished, consistent, and stable user experience, particularly when navigating with a laptop trackpad.

## **Success Criteria**

- Users can edit and delete saved offices through a right-click context menu.
- The office creation modal has an improved UI/UX and visual hierarchy without circular radio indicators.
- Placing furniture or assets triggers a pixel-art smoke particle animation.
- Office modifications are automatically saved.
- The Assets side panel has an improved design, layout, and usability.
- At least eight distinct, customizable animated background patterns are available.
- Excessive trackpad scrolling no longer causes unintended application viewport displacement.

## **Context**

The existing Agentopia application includes a saved office gallery, office creation modal, interactive isometric pixel-art sandbox, sandbox toolbar, and categorized Assets side panel. The following tasks focus on improving these existing interfaces and interactions.

## **Tasks**

### **1. Saved Office Management**

!\[\](orca-paste-1795846112854-2929fb16-b796-4fd7-9d52-0a6e5405c2ff.png)

- Add a right-click context menu to each saved office card on the My Office page.
- Include the following actions:
  - **Edit Office:** Allow users to edit an existing office.
  - **Delete Office:** Allow users to delete an existing office.
- Integrate these actions into the existing office management workflow.

### **2. Office Creation Modal Redesign**

!\[\](orca-paste-1795846132466-64427975-b274-4525-a71d-497a41d0a1c9.png)

- Remove the circular radio buttons and inner dot indicators from the office size and type selection components.
- Use the selection cards themselves to communicate selected and unselected states.
- Improve the overall UI/UX of the office creation modal, including:
  - Visual hierarchy and typography.
  - Component alignment and spacing.
  - Size and type selection cards.
  - Office preview positioning and presentation.
  - Form field organization.
  - Warning message presentation.
  - Footer and action button placement.
- Make the creation process visually cleaner, more intuitive, and consistent with the application.

### **3. Asset Placement Particle Animation**

!\[\](orca-paste-1795846203401-1b5c-409f-9652-090b0aa56603.png)

- Introduce a pixel-art smoke particle sprite animation whenever furniture or an asset is successfully placed inside the office sandbox.
- Position the animation around the newly placed asset.
- Ensure the particle animation complements the existing isometric pixel-art visual style.
- Provide brief and visually satisfying placement feedback to make the office-building experience more interactive and game-like.

### **4. Automatic Office Saving**

!\[\](orca-paste-1795846249684-37302022-30ea-4af2-ab28-dfdf18dd2b4b.png)

- Replace the existing manual-save workflow with automatic saving.
- Automatically persist modifications made within the office sandbox, including furniture placement, removal, layout changes, and customization.
- Ensure saved modifications remain available when users reopen their offices.
- Update the sandbox toolbar to reflect the automatic-saving workflow instead of requiring users to click the existing save button.

### **5. Assets Side Panel Redesign**

!\[\](orca-paste-1795846288924-6ee8a785-a5ee-4255-a0e1-4f8e118a8090.png)

- Improve the overall UI/UX, visual design, organization, and layout of the Assets side panel.
- Refine the following components:
  - Assets and Rooms navigation.
  - Asset category navigation.
  - Asset thumbnail cards.
  - Asset names and labels.
  - Grid spacing and alignment.
  - Scrollable content area.
  - Selected and active component states.
  - Show Legacy toggle placement.
- Improve the utilization of available panel space while making assets easier to browse and select.

### **6. Animated and Customizable Backgrounds**

!\[\](orca-paste-1795846288924-6ee8a785-a5ee-4255-a0e1-4f8e118a8090.png)

- Introduce a new **Background** category within the Assets side panel.
- Create at least eight visually distinct animated background patterns.
- Allow users to select and customize their preferred background pattern.
- Apply the selected background to the canvas area surrounding the isometric office, rather than replacing the office's floor tiles.
- Ensure animated backgrounds complement the existing pixel-art environment without distracting from office-building interactions.
- Integrate background customization into the automatic-saving workflow.

### **7. Trackpad Scrolling and Viewport Stability**

!\[\](orca-paste-1795846525019-044b8168-25a2-4daf-9b51-8cc7b1719528.png)

!\[\](orca-paste-1795846556714-7e9ebdf3-313a-47b2-825b-23e4167cbd8a.png)

- Investigate and resolve the unintended scrolling behavior demonstrated in the provided screenshots.
- Prevent excessive horizontal and vertical trackpad scrolling from shifting the entire application interface.
- Eliminate unintended root-level overflow, overscroll, and viewport displacement.
- Prevent unwanted blank spaces from appearing around the application layout.
- Ensure the sidebar, header, sandbox canvas, toolbars, and Assets side panel remain within their intended viewport boundaries.
- Preserve intentional scrolling within scrollable components and existing canvas navigation interactions.
- Verify that repeated and excessive trackpad gestures do not displace or clip application content.