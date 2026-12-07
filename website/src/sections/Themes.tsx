import { Music, PictureInPicture2, SunMoon } from "lucide-react";
import { Badge } from "../../../src/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../src/components/ui/card";

/** A few of the 65 theme names (src/ui/logo/logoCore.ts THEME_LABELS). */
const THEMES = ["Golden", "Galaxy", "Neon", "Winter", "Gameboy classic", "Arcade CRT", "Halloween", "Matrix"];
/** Some of the built-in tracks (src/music/player.ts). */
const TRACKS = ["The 9 AM Hustle", "Cubicle Sync", "Floor Plan Shuffle"];

export function Themes() {
  return (
    <section id="themes" aria-labelledby="themes-title" className="border-t py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <h2 id="themes-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Make it yours</h2>
        <p className="mt-4 max-w-[60ch] text-muted-foreground">Change how the app looks and sounds, down to the background behind your office.</p>

        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-xl">65 themes</CardTitle>
              <CardDescription>Each one changes the logo, the title screen and the app’s colours.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-wrap gap-2">
                {THEMES.map((t) => (
                  <li key={t}>
                    <Badge variant="outline" className="h-7 px-3 text-sm">{t}</Badge>
                  </li>
                ))}
                <li>
                  <Badge variant="secondary" className="h-7 px-3 text-sm">and 57 more</Badge>
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card className="pt-0 lg:row-span-2">
            <img
              src="/builder-preview.webp"
              width={1280}
              height={720}
              loading="lazy"
              decoding="async"
              alt="The Office Builder with a wooden loft, plants, chairs and a cafe table."
              className="aspect-[4/3] w-full border-b object-cover object-left"
            />
            <CardHeader>
              <CardTitle className="text-xl">Your office, your way</CardTitle>
              <CardDescription>Five starting rooms, 25 background patterns and 14 colours. Build the rest yourself.</CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Music aria-hidden className="size-4 text-muted-foreground" />
                Music while they work
              </CardTitle>
              <CardDescription>56 tracks built in, like:</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-y rounded-lg border text-sm">
                {TRACKS.map((t) => (
                  <li key={t} className="px-3 py-2">{t}</li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <SunMoon aria-hidden className="size-4 text-muted-foreground" />
                Light or dark
              </CardTitle>
              <CardDescription>Pick the look you like.</CardDescription>
            </CardHeader>
            <CardHeader className="mt-2 border-t pt-4">
              <CardTitle className="flex items-center gap-2">
                <PictureInPicture2 aria-hidden className="size-4 text-muted-foreground" />
                Small mode
              </CardTitle>
              <CardDescription>Shrink it to a little window that stays on top.</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>
    </section>
  );
}
