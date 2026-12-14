// Common English irregular forms -> their dictionary headword, for the
// lookup fallback (lookupVariants). The bundled WordNet only has
// headwords, so "ran", "mice" or "children" find nothing on their own;
// the regular suffix rules in lookupVariants can't reach them either.
//
// Deliberately small (the forms a reader meets in fiction): the full
// WordNet exception lists (noun/verb/adj.exc, ~6k rows) could later be
// built into base.db instead. A form is only tried after the exact
// lookup misses, so a form that is also a word of its own ("saw",
// "left", "found") still shows its own entry first.
//
// Format: space-separated "form:base" pairs, lowercase.
const PAIRS =
  // Verbs
  'arose:arise arisen:arise awoke:awake awoken:awake was:be were:be ' +
  'been:be am:be is:be are:be bore:bear borne:bear beaten:beat ' +
  'became:become began:begin begun:begin beheld:behold bent:bend ' +
  'bit:bite bitten:bite bled:bleed blew:blow blown:blow broke:break ' +
  'broken:break bred:breed brought:bring built:build burnt:burn ' +
  'bought:buy caught:catch chose:choose chosen:choose clung:cling ' +
  'came:come crept:creep dealt:deal dug:dig did:do done:do does:do ' +
  'goes:go ' +
  'drew:draw drawn:draw dreamt:dream drank:drink drunk:drink ' +
  'drove:drive driven:drive dwelt:dwell ate:eat eaten:eat fell:fall ' +
  'fallen:fall fed:feed felt:feel fought:fight found:find fled:flee ' +
  'flung:fling flew:fly flown:fly forbade:forbid forbidden:forbid ' +
  'forgot:forget forgotten:forget forgave:forgive forgiven:forgive ' +
  'forsook:forsake forsaken:forsake froze:freeze frozen:freeze got:get ' +
  'gotten:get gave:give given:give went:go gone:go grew:grow ' +
  'grown:grow hung:hang had:have has:have heard:hear hid:hide ' +
  'hidden:hide held:hold kept:keep knelt:kneel knew:know known:know ' +
  'laid:lay lain:lie led:lead leapt:leap learnt:learn left:leave ' +
  'lent:lend lit:light lost:lose made:make meant:mean met:meet paid:pay ' +
  'rode:ride ridden:ride rang:ring rung:ring rose:rise risen:rise ' +
  'ran:run said:say saw:see seen:see sought:seek sold:sell sent:send ' +
  'sewn:sew shook:shake shaken:shake shone:shine shot:shoot shown:show ' +
  'shrank:shrink shrunk:shrink sang:sing sung:sing sank:sink sunk:sink ' +
  'sat:sit slew:slay slain:slay slept:sleep slid:slide slung:sling ' +
  'smote:smite smitten:smite spoke:speak spoken:speak sped:speed ' +
  'spent:spend spun:spin spat:spit spilt:spill sprang:spring ' +
  'sprung:spring stood:stand stole:steal stolen:steal stuck:stick ' +
  'stung:sting strode:stride struck:strike stricken:strike ' +
  'strove:strive striven:strive swore:swear sworn:swear swept:sweep ' +
  'swam:swim swum:swim swung:swing took:take taken:take taught:teach ' +
  'tore:tear torn:tear told:tell thought:think threw:throw thrown:throw ' +
  'trod:tread trodden:tread understood:understand woke:wake woken:wake ' +
  'wore:wear worn:wear wove:weave woven:weave wept:weep won:win ' +
  'wound:wind withdrew:withdraw withdrawn:withdraw wrung:wring ' +
  'wrote:write written:write overcame:overcome undertook:undertake ' +
  'undertaken:undertake mistook:mistake mistaken:mistake ' +
  'foresaw:foresee foreseen:foresee bade:bid bidden:bid ' +
  // Nouns
  'men:man women:woman children:child feet:foot teeth:tooth ' +
  'geese:goose mice:mouse lice:louse oxen:ox dice:die people:person ' +
  'brethren:brother criteria:criterion phenomena:phenomenon ' +
  'cacti:cactus fungi:fungus nuclei:nucleus radii:radius ' +
  'stimuli:stimulus alumni:alumnus larvae:larva vertebrae:vertebra ' +
  'indices:index matrices:matrix vertices:vertex appendices:appendix ' +
  'analyses:analysis crises:crisis theses:thesis hypotheses:hypothesis ' +
  'oases:oasis diagnoses:diagnosis staves:staff ' +
  // Adjectives and adverbs
  'better:good best:good worse:bad worst:bad more:much most:much ' +
  'less:little least:little further:far furthest:far farther:far ' +
  'farthest:far elder:old eldest:old';

const IRREGULAR: ReadonlyMap<string, string> = new Map(
  PAIRS.split(' ').map(pair => {
    const colon = pair.indexOf(':');
    return [pair.slice(0, colon), pair.slice(colon + 1)] as [string, string];
  }),
);

// The headword for an irregular form, or null. `form` must be lowercase.
export const irregularBase = (form: string): string | null =>
  IRREGULAR.get(form) ?? null;
