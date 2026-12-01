By looking at the claude artifact [https://claude.ai/artifact/BwyTg1GcE8sVG8pm3wDJDU](https://claude.ai/artifact/BwyTg1GcE8sVG8pm3wDJDU) It has editor for the Agentopia themes. It contains background, particles, effect, animations and buttons. Now I want to make my own title screen full width and height when the app is start to open. It shows exactly like this for example  
  
![](orca-paste-1796127587980-07e4e8e4-86d7-47ff-9383-c97f3dfa38fb.png)![](orca-paste-1796127740463-e33cb5eb-9147-4214-8b8f-a329592ef05c.png)



# **Objective: Agentopia Title Screen and Customization Settings**

## **Goal**

Implement a full-width and full-height title screen that appears when the Agentopia desktop application launches. The title screen should feature the animated Agentopia logo, a START button, themed backgrounds, particles, and visual effects based on the provided references.

Introduce a dedicated Title Screen customization section in Settings, allowing users to personalize the appearance, animations, and particle effects according to their preferences.

## **Success Criteria**

- The title screen appears when the application launches and occupies the entire application viewport.
- The title screen displays only the Agentopia logo, START button, background, particles, and associated visual effects.
- Users can customize the title screen through a dedicated Settings section.
- Customization controls correctly update their corresponding animations and visual effects.
- Clicking the START button redirects the user to the Home page.

## **Context**

Use the following Claude artifact as the reference for the title screen's design, theme editor, backgrounds, particles, effects, animations, buttons, and customization controls:

- [Agentopia Theme Editor — Claude Artifact](https://claude.ai/artifact/BwyTg1GcE8sVG8pm3wDJDU?utm_source=chatgpt.com)

Use the provided screenshots as additional visual references for the title screen layout and existing Settings interface.

## **Tasks**

### **1. Title Screen Implementation**

- Create a title screen that occupies the full width and height of the application viewport.
- Display the Agentopia logo and START button.
- Incorporate themed backgrounds, particles, animations, and visual effects.
- Follow the visual style and layout of the provided references.
- Redirect users to the Home page when they click START.

### **2. Title Screen Customization Settings**

Add a dedicated **Title Screen** section within the existing Settings page, containing the following customization controls.

#### **Motion**


| Setting       | Description                                                  |
| ------------- | ------------------------------------------------------------ |
| Letter Bounce | Enable or disable letters bouncing in a wave-like animation. |
| Shine Sweep   | Enable or disable a periodic light sweep across the logo.    |


#### **Particles and Effects**


| Setting               | Description                                                                   |
| --------------------- | ----------------------------------------------------------------------------- |
| Effects in This Theme | Control available effects, including embers, sparkles, and letter glints.     |
| Amount                | Adjust particle density. Default: 100%.                                       |
| Speed                 | Adjust particle movement speed. Default: 100%.                                |
| Wind                  | Control the direction of particle movement. Default: None.                    |
| Click Burst Size      | Adjust the size of particle bursts triggered by clicks. Default: 24.          |
| Layer                 | Position particles behind the logo, in front of the logo, or on both layers.  |
| Click Bursts          | Enable or disable sparkle bursts at the clicked position on the title screen. |
| Reset Particles       | Restore particle settings to their default values.                            |


### **3. Visual Customization**

- Allow users to personalize the title screen's background, particle effects, and animations.
- Ensure customization controls update the corresponding title screen elements.
- Maintain consistency with the Agentopia theme editor and the existing Settings interface.
