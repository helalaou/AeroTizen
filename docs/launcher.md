# Use the launcher

These controls are for launcher 2.7.0.

Use **Home** for favourites and **All apps** for the installed apps. Hold **OK**
on a tile to move it or add it to or remove it from Home. AeroTizen uses artwork
from the TV. If artwork is unavailable, the tile shows the app icon and name.

| All apps | Settings |
| --- | --- |
| ![All apps grid](screenshots/all-apps.png) | ![Settings drawer open to Appearance](screenshots/settings.png) |

These browser previews use sample data.

## Personalise Home

- **Appearance.** Choose an **App size** from **Tiny** to **Very large**.
  Choose **Grid** or **Scroll** under **Home app layout**.
- **Backgrounds.** Choose a solid colour, gradient, or animated background. Select
  **Custom** under **Solid colour** or **Gradients** to make your own. Adjust the
  speed of animated backgrounds and preview them. Optional
  [dynamic weather wallpapers](dynamic-weather-wallpapers.md) use nine bundled scenes. See their
  [credits and redistribution terms](../launcher/assets/weather/CREDITS.md).
- **Weather.** Search for your town or postcode, or use the approximate location.
  Choose the temperature units and whether to show weather or the place name.
  Hiding weather stops location and forecast requests when dynamic weather
  wallpapers are off.
- **Clock & status.** Choose **No time** or **No date** to hide either item.
  Use **Network indicator visibility** to show or hide Ethernet or Wi-Fi status.
- **Inputs.** Rename HDMI inputs and choose whether to show disconnected ports
  or Live TV.
- **Bluetooth.** Pair controllers, headphones, keyboards and other devices, give them
  a name and remove them. Put the device in pairing mode, select **Search** next to
  **Add a device**, then **Pair** next to the device. Select **Manage** next to a paired
  device to rename or remove it; Samsung's own settings can't remove a paired device.
  A new name shows only in AeroTizen, not in Samsung's menus, and removing the device
  forgets it. A paired device that isn't connected usually connects when you press one
  of its buttons.
- **Language.** Choose the language for AeroTizen.
- **About this TV.** See the TV's model, software version, memory, storage,
  panel resolution and network connection. IP and MAC addresses stay hidden until
  you select **Show addresses**.

You can open the Samsung app store or switch to Samsung Home from Settings.
The app list can include HbbTV apps such as BBC iPlayer and an optional Fireplace tile.
See [Home button and startup](home-pc-flow.md) for remote button and Art Mode behaviour.

## Continue Watching

Open **Settings → Apps → Continue Watching**. Select **On**, then select apps.
A combined row appears below your Home apps when the selected apps provide records.
The setting starts off. Switching it off hides the row and stops feed reads. Your
app selections stay saved.

The launcher finds apps that declare a Samsung Continue Watching feed. It can read
these feeds on the TV without opening the apps or using root. Empty feeds add no
cards. The launcher disables choices whose app IDs it cannot match.

The row refreshes on startup, on return to AeroTizen, and when you change app
selections. Empty feeds get two short retries during a normal refresh and up to
five minutes of retries at startup. The retries stop when data arrives, when you
leave AeroTizen, or when you switch the feature off. Viewing records stay in memory.

Each app provides the activity times and launch data for its cards. Old records and
approximate times can appear. Records with unknown times sort last, and different
episodes stay separate. Cards show artwork, the source app, and programme progress
when available. Opening the correct programme still needs confirmation per app.

### Stremio

Stremio requires launcher 2.7.0 and the root helper from CLI 3.0.0, or development
builds with both changes. Set up or upgrade the helper using the [root guide](root-cli.md),
then select **Stremio** in Continue Watching.

### Cover art

In **Settings → Apps → Continue Watching**, turn on **Cover art** to show portrait
cards in Standard, Cinema and Diptych. The launcher looks up Cinemeta posters for
visible cards. A title without a poster keeps its source artwork inside the portrait
card.
In Standard, portrait cards omit the title and progress below the artwork. The
poster fills the full height of the original card.

## Cinema layout

Select **Settings → Appearance → Launcher layout → Cinema** for a Home of two
screens. The first holds Continue Watching at the bottom. Press **Down** to turn
to the second: the saved wallpaper returns with a greeting for the time of day, a
horizontally scrolling row of apps at your app size, and the configured inputs
below them. When the weather is shown, the greeting adds the day's weather with its
low and high, and the time of the next sunrise or sunset in your time format. Press **Up** to go back to the card you left. When Continue Watching
is off or has nothing to show, Cinema opens on the second screen. The Standard
layout is the default. Cinema keeps your Standard arrangement preference for when
you switch back.

Each Continue Watching card shows its title and a progress bar over the artwork. With
Cover art on, the cards keep only the progress bar. When a card is in focus, Cinema
centres its title, app name, episode and progress bar vertically between the header controls and the row. The
backdrop fades into black and the saved wallpaper returns when focus moves away from the card. Cinema can
use a separate series backdrop while keeping the app or episode image on the card.

### Cinema backdrops

When you focus a Continue Watching card in Cinema, the launcher checks its local
backdrop cache. A missing or expired entry can trigger a Cinemeta lookup for a
movie or show by IMDb ID or title. The launcher uses the release year if it needs
to distinguish titles with the same name. It saves the image reference by app ID
and content ID for up to 30 days. A complete title search with no match uses the
source app’s artwork for 24 hours before it can search again.

YouTube and titles without a clear backdrop match use the source app's artwork.
Separate backdrops are available in Cinema and Diptych.

## Diptych layout

Select **Settings → Appearance → Launcher layout → Diptych** for a Home in two
columns. The right column holds the pictures: Continue Watching first, then the
apps at your app size, both running off the right edge. The programme in focus grows
from the corner it shares with the apps, and the next ones move along to leave it
room. The left column names what has the focus, with its details: a programme with its
episode, app and progress, an app, or an input with its port and state. The inputs
close that column at the bottom. The arrows move to the nearest item in their
direction, Left from the first app reaches the inputs, and the opposite arrow goes
back along the last moves. While a programme has the focus, its picture fills the
background, as in Cinema. With a custom clock, the clock comes down into the left
column and the header keeps its compact height.
