# **Objective: Dynamic Background Music and Audio Settings**

## **Goal**

Implement a dynamic background music (BGM) system for the title screen and the main application. Integrate music playback with the application's appearance themes and centralize music and sound controls within the application settings.

## **Context**

- Existing BGM directory: `src/assets/bgm`
- Additional music assets: `C:\Users\marka\Downloads\Music Themes`
- The application currently has a music player within the Office Builder category.
- The Appearance settings allow users to select different logo themes.

## **Tasks**

### **1. Title Screen Background Music**

- Add background music to the title screen using the existing BGM assets.
- Make the title screen music dynamically adapt to the selected appearance theme.

### **2. Music Player Relocation**

- Remove the music player from the Office Builder category.
- Relocate the music player to the application's main Settings.
- Allow users to browse, select, and play their preferred music.

### **3. Automatic Music Playback**

- Automatically play a randomly selected track from the existing music library after entering the main application.
- Add an autoplay toggle that allows users to enable or disable automatic music playback upon entering the application.
- Add separate music and sound controls.

### **4. Dynamic Theme-Based Music**

- Associate background music with the available appearance themes.
- Automatically play the corresponding music whenever the user selects a different logo theme.
- Apply the selected theme's corresponding music to both the title screen and the main application.

### **5. Audio Asset Optimization**

- Retrieve the additional music assets from the provided directory.
- Optimize and compress the audio assets to reduce their file sizes without noticeably degrading sound quality.
- Integrate the optimized assets into the application's BGM directory.

## **Success Criteria**

- Background music plays on the title screen.
- The music player is accessible through the main Settings rather than the Office Builder.
- Users can manually select and play available music.
- Randomized automatic playback works when autoplay is enabled.
- Music and sound can be controlled independently.
- Changing the appearance theme automatically updates and plays the corresponding background music.
- Theme-based music is reflected on both the title screen and the main application.
- Audio assets have reduced file sizes while maintaining their perceived sound quality.