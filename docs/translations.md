# Translate AeroTizen

Want AeroTizen in your language, or found a sentence that sounds off? We'd love your help!
You don't need to know how to code.

## The one thing we ask

**At least one native speaker needs to read the whole translation and feel that it sounds
natural.** One person is enough, and that person can be you.

How you get there is up to you:

- Write it yourself. That's great!
- Start with AI, then read every line and fix what sounds wrong. That's fine too.
- Not a native speaker? You can still prepare the file. Just ask a native speaker to check
  it, or tell us in the pull request and we'll look for one together.

## Add a language

1. Check the [open translation issues](https://github.com/helalaou/AeroTizen/issues?q=is%3Aissue%20state%3Aopen%20translators)
   and leave a comment on yours, so two people don't do the same work. If there isn't one
   for your language, feel free to open it.
2. Copy the [English file](../launcher/src/shared/i18n/en.json) and name the copy after your
   language code, such as `ko.json` for Korean or `pt-BR.json` for Brazilian Portuguese.
   Keep it in the same folder, `launcher/src/shared/i18n/`.
3. Translate only the text on the right side of each line:

   ```json
   "home.sunrise": "Sunrise at {{time}}",
   ```

   In French, that becomes:

   ```json
   "home.sunrise": "Lever du soleil à {{time}}",
   ```

4. Keep anything in double curly brackets, like `{{time}}` or `{{appName}}`, exactly as it
   is. AeroTizen fills those in. You can move them to where they fit in your sentence.
5. Read it all once more as if you were using the TV. Short texts are best, since most of
   them are buttons and settings.
6. Open a pull request and tell us which native speaker checked it.

New to GitHub? Share the file in the issue for your language and we'll add it for you.

If you're comfortable with code, you can also add your language to
[catalogues.ts](../launcher/src/shared/i18n/catalogues.ts). If not, leave that part to us.
The technical details are in [CONTRIBUTING.md](../CONTRIBUTING.md#launcher-translations).

## Improve a translation

Even fixing one word helps. Edit the file for your language in
[`launcher/src/shared/i18n/`](../launcher/src/shared/i18n/) and open a pull request, or open
an issue with the text you'd change.

Thank you for helping more people use AeroTizen in their own language!
