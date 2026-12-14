# Using this fork of SnDict

This is a fork of [j-raghavan/sn-dictionary](https://github.com/j-raghavan/sn-dictionary), the offline dictionary plugin for Supernote. Everything the original does still works the same way. This guide covers what the fork adds and how to build, install, set up and keep it up to date.

## What the fork adds

| Feature | Where you find it |
|---|---|
| **Notes on names** (characters, places, anything): summary, nicknames, type, page-stamped lines, spoiler shield | **Add note** under any lookup result |
| **A glossary per series**, with search, filters, export and name suggestions | The **Glossary** button in the plugin sidebar |
| **Find in book**: every page that mentions a name | **Find in book** on a note |
| **Note types you choose**: rename, reorder, hide, add your own | Settings → Notes → **Note types** |
| **Word forms per dictionary**: English rules only on English dictionaries, Portuguese rules on Portuguese ones | Settings → Dictionaries → the **EN / PT / Off** chip on each row |
| **A dictionary list per folder of books** | Settings → **This folder: …** |
| **Did you mean** when a word isn't found | Under "No definition found" in the popup |

## 1. Get the plugin

You need a file called `SnDict.snplg`. There are two ways to get one.

**From GitHub (no tools needed).** Every push to the fork runs CI, and the CI run keeps the built plugin.

1. Open [Actions → CI](https://github.com/IRKnyazev/sn-dictionary/actions/workflows/ci.yml) and pick the latest green run on `feat/reading-companion`.
2. Under **Artifacts**, download `plugin-linux-<commit>`. It's a zip; `SnDict.snplg` is inside.

CI keeps artifacts for 30 days. If the list is empty, push a commit or re-run the workflow. For a lasting download, make a release (section 8).

**Build it yourself (macOS, Linux or WSL).** You need Node.js 18+, a JDK 17 and the Android SDK with NDK, because the plugin has native code.

```bash
git clone https://github.com/IRKnyazev/sn-dictionary.git
```

```bash
cd sn-dictionary && git checkout feat/reading-companion
```

```bash
npm ci
```

```bash
ANDROID_HOME=$HOME/Android/Sdk ./buildPlugin.sh
```

The result is `build/outputs/SnDict.snplg`. The first build downloads WordNet and the thesaurus sources, so it needs a network connection. Check that the file holds the native part:

```bash
unzip -l build/outputs/SnDict.snplg | grep app.npk
```

A `.snplg` without `app.npk` can't open its dictionaries. `buildPlugin.ps1` (Windows) can't build it; use WSL.

## 2. Install or update on the Supernote

1. **If you're updating**, back up first: lookup popup → ⚙ → **Backup** → **Export**. This copies your saved words, notes and settings (`user.db`) and your imported dictionaries to a folder under `MyStyle/`.
2. Copy `SnDict.snplg` to the `MyStyles` folder on the device, using the Supernote Partner app or USB.
3. On the Supernote: **Settings → Apps → Plugins → Add Plugin**, then pick the file.
4. The plugin shows as **Dictionary**.

If anything is missing after an update, use ⚙ → **Backup** → **Restore** with the folder from step 1, then close and reopen the plugin.

## 3. Look things up

- **In a document (EPUB, PDF):** select a word with the text-selection tool, then tap **Lookup**.
- **In a note:** lasso the handwriting, then tap **Lookup**.

If nothing is found as written, the plugin tries these, in order:

1. **Clean-up:** without punctuation, hyphens or a possessive `'s`.
2. **Word forms:** for dictionaries set to EN or PT (section 4).
3. **Did you mean:** if it still finds nothing, the popup shows up to five close words from your dictionaries. Tap one to look it up. It ignores accents when comparing, and allows one or two wrong letters depending on word length.

You can also edit the word in the popup's field and look it up again.

## 4. Portuguese (or any second language)

You already have a Portuguese dictionary imported, so start at step 2.

1. **Import a dictionary.** Drop a StarDict folder (`.ifo`, `.idx`, `.dict.dz`) or a CSV into `MyStyle/SnDict/` and reopen the plugin. To mark it Portuguese from the start, put a `meta.json` next to it:

   ```json
   { "name": "Português", "language": "pt" }
   ```

2. **Set its word forms to PT.** Open any lookup, tap ⚙. On the dictionary's row, tap the small chip until it reads **PT**, then tap **Save**.
   - An import without `meta.json` has an unknown language and starts on **Off**, so this step matters.
   - WordNet and your saved words stay on **EN**.
   - The chip is the same in every folder.

3. **Give your Portuguese books their own list (optional).**
   1. Keep the books in one folder, for example `Document/Livros`.
   2. Open a book there, look up a word, then tap ⚙.
   3. Tap **This folder: Livros**.
   4. Move the Portuguese dictionary to the top and untick WordNet if you don't want English results there.
   5. Tap **Save**.

   Books in other folders keep using the main list (**Every book**). To drop the folder's own list, open Settings from a book in that folder and tap **Use the main list in this folder**.

**What PT word forms handle** when a word isn't in the dictionary as written:

| You select | It looks up |
|---|---|
| `disse-lhe`, `fazê-lo`, `dir-lhe-ei`, `fá-lo-á` | `dizer`, `fazer` (pronoun attached to the verb) |
| `canções`, `papéis`, `animais`, `irmã`, `gatinho`, `felizmente` | `canção`, `papel`, `animal`, `irmão`, `gato`, `feliz` |
| `fiquei`, `conheço`, `trouxeram`, `foi` | `ficar`, `conhecer`, `trazer`, `ser` / `ir` |
| `acção`, `óptimo`, `idéia`, `freqüente`, `vôo` | `ação`, `ótimo`, `ideia`, `frequente`, `voo` (pre-1990 spellings) |
| `voce`, `nao`, `informacoes`, `coracao` | `você`, `não`, `informações`, `coração` (missing accents) |

The exact word always wins: if the dictionary has `pares`, you get `pares`. English rules never run on a PT dictionary, so `pares` won't turn into English `pare`. Portuguese rules never reach WordNet either.

A dictionary in another language (French, German…) gets the clean-up and Did you mean, but no word-form guesses. Leave it on **Off**.

## 5. Notes on names (the reading companion)

**Add a note.** Look up a name, then tap **Add note** under the results. A note has:

- a **name**;
- **nicknames**, separated by commas. Looking up any of them opens the same note;
- a **type**;
- a **summary**.

**Choose the series.** The first time you add a note in a book, the plugin asks which series the book belongs to. It suggests the series of other books in the same folder, or a new series named after the folder.

- Notes in a series show only in that series' books.
- Notes in **General** show everywhere.

**Keep it up to date.**

- **Add line** adds a line stamped with the page you're on, for example "p. 210: turns out to be the traitor".
- **Edit** changes the name, nicknames, type or summary. An old name is kept as a nickname.
- The note's trail shows where each line was written. Tap a page to jump there, even in another book of the series.

**Spoiler shield** (⚙ → Notes, on by default). Lines you wrote further on in this book stay hidden until you tap **Show**.

**Find in book.** Lists every page that mentions the name or a nickname: the first mention, then a snippet per page. Tap one to jump there. This works in documents with text (EPUB, PDF), not in handwritten notes.

**The Glossary** is the sidebar button in notes and documents.

- It shows every note in this book's series plus General, or in all series.
- You can search, filter by type, and sort A–Z, by latest change, or by first page.
- **Names you might want to note** (in a document) lists capitalised names that keep appearing in the pages you've read so far and aren't notes yet. Tap one to start a note.
  - Words right after an opening quote or dash (`«Quem`, `“Who`, `— Então`) count as the start of a sentence, not as names.
- **Export glossary** writes `EXPORT/SnDict/Glossary - <series>.md` (to read) and `.csv` (for a spreadsheet). Notes are grouped by type, in your type order.
- From the Glossary you can also change a book's series, rename a series, or delete an empty one.

## 6. Note types for any story

The default types are **Character, Place, Group, Item, Event, Theme, Term**. **Magic** is also there, but hidden. Change them in ⚙ → Notes → **Note types**. Every change is saved at once; there's no Save button for this part.

- **Rename:** tap **Rename**, type a name, then tap **Save** (or press Enter). For a built-in type, an empty name brings back its original name.
- **↑ / ↓:** change the order. The note form, the glossary filter and exports all follow it.
- **Hide:** takes a type out of the note form. Notes that already have it keep it, and the glossary still lets you filter by it.
  - Hidden types appear under **Hidden:**. Tap **+ Name** to show one again.
- **New type → Add:** adds your own type, up to 40 types in total.
- **Default types:** brings back the built-in list. Types you added are hidden, not deleted, so notes that use them keep their names.

Some starting points:

| Kind of book | Types |
|---|---|
| Epic fantasy | Character, Place, House (rename Group), Spell (show Magic, rename it), Creature, Artefact (rename Item), Event |
| Science fiction | Character, Planet (rename Place), Ship, Faction (rename Group), Tech (rename Item), Event |
| Mystery | Suspect (rename Character), Place, Clue (rename Item), Alibi, Event |
| Historical / literary | Character, Place, Family (rename Group), Event, Theme, Term |

Types are the same for every series. A type you don't use in one series costs nothing there; hide it if it gets in the way.

## 7. Lookup history and Kindle export

Every lookup in a document is saved in `EXPORT/SnDict/vocab.db` with the sentence, book and time. ⚙ → Lookup history → **Make a Kindle copy** writes `EXPORT/SnDict/Kindle/vocab.db` in Kindle's Vocabulary Builder format, for flashcard tools.

The history doesn't record a language, so the Kindle copy marks every word as English (`en`). For Portuguese words, change the language in the flashcard tool when you import.

## 8. Working on the fork

**Branches.**

- `master` tracks upstream.
- `feat/reading-companion` holds this fork's work. CI runs on both.

**Keep up with upstream.**

```bash
git remote add upstream https://github.com/j-raghavan/sn-dictionary.git
```

```bash
git fetch upstream && git checkout master && git merge upstream/master && git push origin master
```

```bash
git checkout feat/reading-companion && git merge master
```

**Make a release.** Releases are built from `master`.

1. Open [Actions → Release](https://github.com/IRKnyazev/sn-dictionary/actions/workflows/release.yml) and choose **Run workflow**.
2. Type a version above the one in `package.json` (1.4.0 when the fork started), for example `1.5.0`. A blank version bumps the patch number of the latest `v*` tag; with no tag yet it would start at `0.1.0`.
3. The workflow then:
   1. runs the tests;
   2. builds `SnDict.snplg`;
   3. commits the version bump to `master` and tags it `vX.Y.Z`;
   4. publishes a GitHub Release with the `.snplg` attached.

**Checks.** CI runs these, and they must pass:

```bash
npm test
```

```bash
npm run lint && npx tsc --noEmit -p .
```

`npm test` runs about 2,000 tests. Coverage must stay at 97% or more, or the run fails.

**Where things live.**

| Area | Files |
|---|---|
| Lookup fallbacks | `src/core/dict/lookupVariants.ts` (clean-up, English), `portugueseForms.ts` (Portuguese), `fallbackLookup.ts` (rounds per language) |
| Word forms and folder lists | `src/core/dict/dictProfiles.ts` (settings), `src/core/dict/sqlite/bootstrap.ts` (which dictionaries a lookup uses) |
| Did you mean | `src/core/dict/suggestWords.ts` |
| Notes | `src/core/notes/*` (data, export, find in book, name suggestions), `src/core/dict/sqlite/notes.ts` (storage), `src/ui/notes/*` (popup, glossary) |
| Note types | `src/core/notes/noteTypes.ts`, `src/ui/notes/noteTypesStore.ts`, `src/ui/notes/NoteTypesSection.tsx` |
| Settings screen | `src/ui/SettingsPanel.tsx` |
| UI text in seven languages | `src/i18n/i18n.ts` (a test fails if a language misses a string) |
| Design decisions | `docs/adr/` — notes are [ADR-0013](adr/0013-reading-companion-notes.md), lookup fallbacks [ADR-0012](adr/0012-lookup-fallback-variants.md) |

**Where settings are stored.** Everything below is in `user.db`, in the `app_settings` table, as JSON. Backup → Export includes it.

| Setting | Holds |
|---|---|
| `dictForms` | Only the EN / PT / Off choices that differ from each dictionary's default |
| `folderDicts` | Each folder's own list |
| `noteTypes` | Your type list |

## 9. Troubleshooting

| Problem | What to check |
|---|---|
| A Portuguese word with a pronoun attached (`deu-lhe`) isn't found | The dictionary's chip must read **PT** (⚙ → Dictionaries), then **Save**. |
| English results crowd out Portuguese ones | Give the books' folder its own list with the Portuguese dictionary first, or untick WordNet there. |
| **This folder** isn't offered in Settings | Settings shows it only when opened from a lookup in a file inside a folder. |
| Did you mean shows nothing | It needs a word of at least three letters, and a dictionary word that starts with the same three letters (two for a three-letter word), accents aside. |
| A type disappeared from the note form | It's hidden: ⚙ → Notes → Note types → **Hidden:** → tap **+ Name**. |
| Notes from another series show up | Check which series the book is in: the Glossary shows it and lets you change it. |
