// Bilingual UI chrome for the popup and the toolbar buttons. The
// dictionary CONTENT stays English (WordNet) — users who want
// non-English content build their own .snplg via the Prong B
// converter — but the surrounding labels, the plugin name, and the
// button names render in the user's locale.
//
// Locale detection: try Intl.Collator's resolved locale (works in
// modern Hermes / JSC), fall back to en. The detected locale is
// resolved once at module load and reused — locale doesn't change
// during a plugin session.
//
// Strings the user actually sees:
//   - The plugin name on the plugin manager card (driven by
//     PluginConfig.json's `name` field, which the firmware parses
//     as a JSON-encoded {locale: string} map; see Sticker plugin
//     for a working precedent).
//   - The button label in the lasso / DOC selection toolbar
//     (driven by registerButton's `button.name`, same JSON-encoded
//     map convention).
//   - The popup labels: "Synonyms", "OCR", "No definition found
//     for", "Close".

export type StringId =
  | 'popup.synonyms'
  | 'popup.ocr'
  | 'popup.notFoundFor'
  | 'popup.close'
  | 'popup.loading'
  | 'popup.recognizing'
  | 'popup.fontSmaller'
  | 'popup.fontLarger'
  | 'popup.pronunciation'
  | 'popup.definition'
  | 'popup.thesaurus'
  | 'popup.antonyms'
  | 'popup.noThesaurus'
  | 'popup.lookUp'
  | 'popup.editOcr'
  | 'popup.addDefinition'
  | 'popup.headword'
  | 'popup.definitionBody'
  | 'popup.save'
  | 'popup.addEmptyError'
  | 'popup.addFailedError'
  | 'popup.copy'
  | 'popup.copied'
  | 'popup.copyFailed'
  | 'popup.maximize'
  | 'popup.restore'
  | 'settings.open'
  | 'settings.title'
  | 'settings.back'
  | 'settings.save'
  | 'settings.saved'
  | 'settings.saveFailed'
  | 'settings.dictionaries'
  | 'settings.moveUp'
  | 'settings.moveDown'
  | 'settings.enableDict'
  | 'settings.disableDict'
  | 'settings.allDisabled'
  | 'popup.didYouMean'
  | 'settings.scopeAll'
  | 'settings.scopeFolder'
  | 'settings.folderNoList'
  | 'settings.folderUseMain'
  | 'settings.formsLabel'
  | 'settings.formsEn'
  | 'settings.formsPt'
  | 'settings.formsOff'
  | 'settings.formsEnName'
  | 'settings.formsPtName'
  | 'settings.formsOffName'
  | 'settings.formsHint'
  | 'settings.sources'
  | 'settings.keepSources'
  | 'settings.keepSourcesHint'
  | 'settings.keepPrompt'
  | 'settings.removeDict'
  | 'settings.deleteDictPrompt'
  | 'settings.deleteSourcesLeft'
  | 'settings.export'
  | 'settings.exportFolder'
  | 'settings.newFolder'
  | 'settings.exportNoSpace'
  | 'settings.exportPluginDir'
  | 'settings.exportDone'
  | 'settings.restore'
  | 'settings.restorePrompt'
  | 'settings.restoreDone'
  | 'settings.restoreReopen'
  | 'settings.restoreNoBackup'
  | 'settings.restoreSnapshotFailed'
  | 'common.keep'
  | 'common.delete'
  | 'common.cancel'
  | 'notes.addNote'
  | 'notes.editNote'
  | 'notes.addLine'
  | 'notes.deletePrompt'
  | 'notes.name'
  | 'notes.nicknames'
  | 'notes.nicknamesHint'
  | 'notes.summary'
  | 'notes.type'
  | 'notes.typeNone'
  | 'notes.cat.character'
  | 'notes.cat.place'
  | 'notes.cat.magic'
  | 'notes.cat.group'
  | 'notes.cat.item'
  | 'notes.cat.term'
  | 'notes.cat.event'
  | 'notes.cat.theme'
  | 'notes.saveIn'
  | 'notes.general'
  | 'notes.generalHint'
  | 'notes.whichSeries'
  | 'notes.newSeries'
  | 'notes.noSeries'
  | 'notes.seriesName'
  | 'notes.also'
  | 'notes.created'
  | 'notes.edited'
  | 'notes.renamedFrom'
  | 'notes.page'
  | 'notes.laterLines'
  | 'notes.show'
  | 'notes.goToPage'
  | 'notes.line'
  | 'notes.editLine'
  | 'notes.lineHint'
  | 'notes.emptyName'
  | 'notes.emptyLine'
  | 'notes.exists'
  | 'notes.tooLong'
  | 'notes.unavailable'
  | 'notes.notes'
  | 'notes.spoilerShield'
  | 'notes.spoilerShieldHint'
  | 'notes.types'
  | 'notes.typesHint'
  | 'notes.typeRename'
  | 'notes.typeHide'
  | 'notes.typesHidden'
  | 'notes.typeNew'
  | 'notes.typeAdd'
  | 'notes.typesReset'
  | 'notes.findInBook'
  | 'notes.searching'
  | 'notes.found'
  | 'notes.stop'
  | 'notes.firstMention'
  | 'notes.earlierPages'
  | 'notes.thisPage'
  | 'notes.laterPages'
  | 'notes.noMentions'
  | 'notes.noText'
  | 'notes.morePages'
  | 'notes.more'
  | 'notes.noMatches'
  | 'notes.allSeries'
  | 'notes.glossary'
  | 'notes.search'
  | 'notes.sortAZ'
  | 'notes.sortRecent'
  | 'notes.sortFirstPage'
  | 'notes.allTypes'
  | 'notes.empty'
  | 'notes.series'
  | 'notes.books'
  | 'notes.noteCount'
  | 'notes.rename'
  | 'notes.deleteSeries'
  | 'notes.seriesNotEmpty'
  | 'notes.seriesExists'
  | 'notes.changeSeries'
  | 'notes.thisBook'
  | 'notes.export'
  | 'notes.exported'
  | 'notes.exportFailed'
  | 'notes.suggest'
  | 'notes.scan'
  | 'notes.timesSeen'
  | 'notes.noSuggestions'
  | 'history.title'
  | 'history.kindle'
  | 'history.kindleHint'
  | 'history.kindleDone'
  | 'history.kindleEmpty'
  | 'history.kindleFailed'
  | 'notes.suggestHint'
  | 'notes.noPage'
  | 'notes.exporting'
  | 'notes.exportPartial'
  | 'files.noAccess';

// Locale codes use the firmware's convention: en, zh_CN, zh_TW, ja,
// th, nl. Underscore (not hyphen) matches PluginButton.nameMap shape
// observed in logcat for sibling plugins.
const STRINGS: Record<string, Partial<Record<StringId, string>>> = {
  en: {
    'popup.synonyms': 'Synonyms',
    'popup.ocr': 'OCR',
    'popup.notFoundFor': 'No definition found for',
    'popup.close': 'Close',
    'popup.loading': 'Loading…',
    'popup.recognizing': 'Recognizing…',
    'popup.fontSmaller': 'Decrease text size',
    'popup.fontLarger': 'Increase text size',
    'popup.pronunciation': 'Pronunciation',
    'popup.definition': 'Definition',
    'popup.thesaurus': 'Thesaurus',
    'popup.antonyms': 'Antonyms',
    'popup.noThesaurus': 'No synonyms or antonyms available.',
    'popup.lookUp': 'Look up',
    'popup.editOcr': 'Edit recognized text',
    'popup.addDefinition': 'Add definition',
    'popup.headword': 'Headword',
    'popup.definitionBody': 'Definition',
    'popup.save': 'Save',
    'popup.addEmptyError': 'Enter a headword and a definition.',
    'popup.addFailedError': 'Could not save — please try again.',
    'popup.copy': 'Copy',
    'popup.copied': 'Copied',
    'popup.copyFailed': "Couldn't copy",
    'popup.maximize': 'Maximize window',
    'popup.restore': 'Restore window',
    'settings.open': 'Settings',
    'settings.title': 'Settings',
    'settings.back': 'Back',
    'settings.save': 'Save',
    'settings.saved': 'Settings saved',
    'settings.saveFailed': "Couldn't save settings",
    'settings.dictionaries': 'Dictionaries',
    'settings.moveUp': 'Move up',
    'settings.moveDown': 'Move down',
    'settings.enableDict': 'Enable',
    'settings.disableDict': 'Disable',
    'settings.allDisabled': 'All dictionaries are off — lookups return nothing.',
    'popup.didYouMean': 'Did you mean:',
    'settings.scopeAll': 'Every book',
    'settings.scopeFolder': 'This folder: {name}',
    'settings.folderNoList': 'Books in this folder use the main list. Save here to give the folder a list of its own.',
    'settings.folderUseMain': 'Use the main list in this folder',
    'settings.formsLabel': 'Word forms',
    'settings.formsEn': 'EN',
    'settings.formsPt': 'PT',
    'settings.formsOff': 'Off',
    'settings.formsEnName': 'English',
    'settings.formsPtName': 'Portuguese',
    'settings.formsOffName': 'none',
    'settings.formsHint': 'EN / PT / Off: which word-form guesses a dictionary gets when a word is not found as written (plurals, verb endings, attached pronouns, missing accents). The same in every folder.',
    'settings.sources': 'Import sources',
    'settings.keepSources': 'Keep source files after import',
    'settings.keepSourcesHint':
      'When off, sideloaded files are deleted after a verified import.',
    'settings.keepPrompt':
      'Keep a copy of your custom dictionary in MyStyle/SnDict/ after indexing? Choose Delete to remove the source file once the dictionary is built.',
    'settings.removeDict': 'Remove',
    'settings.deleteDictPrompt':
      'Remove this dictionary? Its database and any leftover source files are deleted; it will not reappear on reload.',
    'settings.deleteSourcesLeft':
      "Dictionary removed, but its source files couldn't be deleted — it may reappear the next time the plugin reloads.",
    'settings.export': 'Export dictionaries',
    'settings.exportFolder': 'Use this folder',
    'settings.newFolder': 'New folder',
    'settings.exportNoSpace': 'Not enough free space to export — nothing was copied.',
    'settings.exportPluginDir':
      "Choose a folder outside the plugin's own storage to export to.",
    'settings.exportDone': 'Export complete',
    'settings.restore': 'Restore from here',
    'settings.restorePrompt':
      'Restore from this backup? This replaces your current dictionaries and saved words.',
    'settings.restoreDone': 'Restored',
    'settings.restoreReopen': 'reopen the plugin to finish',
    'settings.restoreNoBackup': 'No dictionary backups found in this folder.',
    'settings.restoreSnapshotFailed':
      "Couldn't save a safety backup — nothing was changed.",
    'common.keep': 'Keep',
    'common.delete': 'Delete',
    'common.cancel': 'Cancel',
    'notes.addNote': 'Add note',
    'notes.editNote': 'Edit',
    'notes.addLine': 'Add line',
    'notes.deletePrompt': 'Delete the note "{word}" with its nicknames and lines?',
    'notes.name': 'Name',
    'notes.nicknames': 'Nicknames',
    'notes.nicknamesHint': 'Separate with commas',
    'notes.summary': 'Summary',
    'notes.type': 'Type',
    'notes.typeNone': 'None',
    'notes.cat.character': 'Character',
    'notes.cat.place': 'Place',
    'notes.cat.magic': 'Magic',
    'notes.cat.group': 'Group',
    'notes.cat.item': 'Item',
    'notes.cat.term': 'Term',
    'notes.cat.event': 'Event',
    'notes.cat.theme': 'Theme',
    'notes.saveIn': 'Save in',
    'notes.general': 'General',
    'notes.generalHint': 'every book',
    'notes.whichSeries': 'Which series is this book in?',
    'notes.newSeries': 'New series',
    'notes.noSeries': 'No series',
    'notes.seriesName': 'Series name',
    'notes.also': 'Also',
    'notes.created': 'Created',
    'notes.edited': 'Summary edited',
    'notes.renamedFrom': 'Renamed from {name}',
    'notes.page': 'p. {n}',
    'notes.laterLines': '{n} from later pages',
    'notes.show': 'Show',
    'notes.goToPage': 'Go to page {n}',
    'notes.line': 'Line',
    'notes.editLine': 'Edit line',
    'notes.lineHint': 'Leave empty to remove the line.',
    'notes.emptyName': 'Enter a name.',
    'notes.emptyLine': 'Enter some text.',
    'notes.exists': 'There is already a note with this name here.',
    'notes.tooLong': 'Too long — please shorten it.',
    'notes.unavailable': 'Notes are unavailable — saved words are read-only.',
    'notes.notes': 'Notes',
    'notes.spoilerShield': 'Hide lines from later pages',
    'notes.spoilerShieldHint': 'Lines you wrote further on in this book stay hidden until you tap Show.',
    'notes.types': 'Note types',
    'notes.typesHint': 'The types offered when you write a note. Rename, reorder or hide them, or add your own. A hidden type stays on the notes that have it.',
    'notes.typeRename': 'Rename',
    'notes.typeHide': 'Hide',
    'notes.typesHidden': 'Hidden:',
    'notes.typeNew': 'New type',
    'notes.typeAdd': 'Add',
    'notes.typesReset': 'Default types',
    'notes.findInBook': 'Find in book',
    'notes.searching': 'Searching… p. {page} of {total}',
    'notes.found': '{n} found',
    'notes.stop': 'Stop',
    'notes.firstMention': 'First mention: p. {n}',
    'notes.earlierPages': 'Earlier pages',
    'notes.thisPage': 'This page',
    'notes.laterPages': 'Later pages: {n}',
    'notes.noMentions': 'Not found in this book.',
    'notes.noText': 'This file has no searchable text.',
    'notes.morePages': '{n} more pages',
    'notes.more': '{n} more',
    'notes.noMatches': 'No matching notes.',
    'notes.allSeries': 'All series',
    'notes.glossary': 'Glossary',
    'notes.search': 'Search',
    'notes.sortAZ': 'A–Z',
    'notes.sortRecent': 'Recent',
    'notes.sortFirstPage': 'By page',
    'notes.allTypes': 'All',
    'notes.empty': 'No notes yet.',
    'notes.series': 'Series',
    'notes.books': '{n} books',
    'notes.noteCount': '{n} notes',
    'notes.rename': 'Rename',
    'notes.deleteSeries': 'Delete series',
    'notes.seriesNotEmpty': 'Move or delete its notes first.',
    'notes.seriesExists': 'A series with this name already exists.',
    'notes.changeSeries': 'Change series',
    'notes.thisBook': 'This book',
    'notes.export': 'Export glossary',
    'notes.exported': 'Saved to {path}',
    'notes.exportFailed': "Couldn't export.",
    'notes.suggest': 'Names you might want to note',
    'notes.scan': 'Scan this book',
    'notes.timesSeen': '×{n}',
    'notes.noSuggestions': 'No new names found.',
    'history.title': 'Lookup history',
    'history.kindle': 'Make a Kindle copy',
    'history.kindleHint': 'Writes EXPORT/SnDict/Kindle/vocab.db in the Kindle Vocabulary Builder format, for flashcard tools made for Kindle.',
    'history.kindleDone': 'Saved {n} lookups to EXPORT/SnDict/Kindle/vocab.db',
    'history.kindleEmpty': 'No lookups recorded yet.',
    'history.kindleFailed': "Couldn't make the copy.",
    'notes.suggestHint': "Capitalized names from the pages up to this one that aren't notes yet.",
    'notes.noPage': "Couldn't tell which page you're on. Scan again.",
    'notes.exporting': 'Exporting…',
    'notes.exportPartial': 'Only {path} was saved; the rest failed.',
    'files.noAccess': "SnDict isn't allowed to save files. Allow its file access, then try again.",
  },
  zh_CN: {
    'popup.synonyms': '同义词',
    'popup.ocr': '识别',
    'popup.notFoundFor': '未找到定义：',
    'popup.close': '关闭',
    'popup.loading': '加载中…',
    'popup.recognizing': '识别中…',
    'popup.fontSmaller': '缩小文字',
    'popup.fontLarger': '放大文字',
    'popup.pronunciation': '发音',
    'popup.definition': '释义',
    'popup.thesaurus': '词库',
    'popup.antonyms': '反义词',
    'popup.noThesaurus': '暂无同义词或反义词。',
    'popup.lookUp': '查询',
    'popup.editOcr': '编辑识别文字',
    'popup.addDefinition': '添加释义',
    'popup.headword': '词条',
    'popup.definitionBody': '释义',
    'popup.save': '保存',
    'popup.addEmptyError': '请输入词条和释义。',
    'popup.addFailedError': '保存失败，请重试。',
    'popup.copy': '复制',
    'popup.copied': '已复制',
    'popup.copyFailed': '复制失败',
    'popup.maximize': '最大化窗口',
    'popup.restore': '还原窗口',
    'settings.open': '设置',
    'settings.title': '设置',
    'settings.back': '返回',
    'settings.save': '保存',
    'settings.saved': '设置已保存',
    'settings.saveFailed': '无法保存设置',
    'settings.dictionaries': '词典',
    'settings.moveUp': '上移',
    'settings.moveDown': '下移',
    'settings.enableDict': '启用',
    'settings.disableDict': '停用',
    'settings.allDisabled': '所有词典均已关闭——查询将无结果。',
    'popup.didYouMean': '您是不是要找：',
    'settings.scopeAll': '所有书籍',
    'settings.scopeFolder': '此文件夹：{name}',
    'settings.folderNoList': '此文件夹中的书籍使用主列表。在此保存即可为该文件夹设置单独的列表。',
    'settings.folderUseMain': '此文件夹改用主列表',
    'settings.formsLabel': '词形',
    'settings.formsEn': 'EN',
    'settings.formsPt': 'PT',
    'settings.formsOff': '关',
    'settings.formsEnName': '英语',
    'settings.formsPtName': '葡萄牙语',
    'settings.formsOffName': '无',
    'settings.formsHint': 'EN / PT / 关：查不到原词时，该词典接受哪种语言的词形推测（复数、动词词尾、附着代词、缺失的重音符号）。所有文件夹通用。',
    'settings.sources': '导入源文件',
    'settings.keepSources': '导入后保留源文件',
    'settings.keepSourcesHint': '关闭时，验证导入后将删除侧载文件。',
    'settings.keepPrompt': '索引后在 MyStyle/SnDict/ 文件夹中保留自定义词典的副本吗？选择“删除”可在词典构建完成后移除源文件。',
    'settings.removeDict': '移除',
    'settings.deleteDictPrompt':
      '要移除此词典吗？将删除其数据库及任何残留的源文件；重新加载后不会再次出现。',
    'settings.deleteSourcesLeft':
      '词典已移除，但其源文件无法删除——插件下次重新加载时可能会再次出现。',
    'settings.export': '导出词典',
    'settings.exportFolder': '使用此文件夹',
    'settings.newFolder': '新建文件夹',
    'settings.exportNoSpace': '可用空间不足，无法导出——未复制任何文件。',
    'settings.exportPluginDir': '请选择插件自身存储目录之外的文件夹进行导出。',
    'settings.exportDone': '导出完成',
    'settings.restore': '从此处恢复',
    'settings.restorePrompt': '要从此备份恢复吗？这将替换您当前的词典和已保存的单词。',
    'settings.restoreDone': '已恢复',
    'settings.restoreReopen': '请重新打开插件以完成',
    'settings.restoreNoBackup': '此文件夹中未找到词典备份。',
    'settings.restoreSnapshotFailed': '无法创建安全备份——未做任何更改。',
    'common.keep': '保留',
    'common.delete': '删除',
    'common.cancel': '取消',
    'notes.addNote': '添加笔记',
    'notes.editNote': '编辑',
    'notes.addLine': '添加一行',
    'notes.deletePrompt': '删除笔记“{word}”及其别名和记录？',
    'notes.name': '名称',
    'notes.nicknames': '别名',
    'notes.nicknamesHint': '用逗号分隔',
    'notes.summary': '摘要',
    'notes.type': '类型',
    'notes.typeNone': '无',
    'notes.cat.character': '人物',
    'notes.cat.place': '地点',
    'notes.cat.magic': '魔法',
    'notes.cat.group': '组织',
    'notes.cat.item': '物品',
    'notes.cat.term': '术语',
    'notes.cat.event': '事件',
    'notes.cat.theme': '主题',
    'notes.saveIn': '保存到',
    'notes.general': '通用',
    'notes.generalHint': '所有书',
    'notes.whichSeries': '这本书属于哪个系列？',
    'notes.newSeries': '新系列',
    'notes.noSeries': '不属于系列',
    'notes.seriesName': '系列名称',
    'notes.also': '又名',
    'notes.created': '创建',
    'notes.edited': '摘要已修改',
    'notes.renamedFrom': '由“{name}”改名',
    'notes.page': '第{n}页',
    'notes.laterLines': '后面页面的 {n} 条',
    'notes.show': '显示',
    'notes.goToPage': '转到第{n}页',
    'notes.line': '记录',
    'notes.editLine': '编辑记录',
    'notes.lineHint': '留空即删除此记录。',
    'notes.emptyName': '请输入名称。',
    'notes.emptyLine': '请输入内容。',
    'notes.exists': '这里已有同名笔记。',
    'notes.tooLong': '内容过长，请缩短。',
    'notes.unavailable': '笔记不可用——已保存的词条为只读。',
    'notes.notes': '笔记',
    'notes.spoilerShield': '隐藏后面页面的记录',
    'notes.spoilerShieldHint': '在本书更后面写的记录会被隐藏，点“显示”可查看。',
    'notes.types': '笔记类型',
    'notes.typesHint': '写笔记时可选的类型。可以重命名、排序、隐藏，或添加自己的类型。隐藏的类型仍保留在已有的笔记上。',
    'notes.typeRename': '重命名',
    'notes.typeHide': '隐藏',
    'notes.typesHidden': '已隐藏：',
    'notes.typeNew': '新类型',
    'notes.typeAdd': '添加',
    'notes.typesReset': '默认类型',
    'notes.findInBook': '在书中查找',
    'notes.searching': '正在搜索…第{page}/{total}页',
    'notes.found': '找到 {n} 处',
    'notes.stop': '停止',
    'notes.firstMention': '首次出现：第{n}页',
    'notes.earlierPages': '前面的页面',
    'notes.thisPage': '本页',
    'notes.laterPages': '后面的页面：{n}',
    'notes.noMentions': '本书中未找到。',
    'notes.noText': '此文件没有可搜索的文字。',
    'notes.morePages': '还有 {n} 页',
    'notes.more': '还有 {n} 条',
    'notes.noMatches': '没有匹配的笔记。',
    'notes.allSeries': '全部系列',
    'notes.glossary': '词汇表',
    'notes.search': '搜索',
    'notes.sortAZ': 'A–Z',
    'notes.sortRecent': '最近',
    'notes.sortFirstPage': '按页码',
    'notes.allTypes': '全部',
    'notes.empty': '还没有笔记。',
    'notes.series': '系列',
    'notes.books': '{n} 本书',
    'notes.noteCount': '{n} 条笔记',
    'notes.rename': '重命名',
    'notes.deleteSeries': '删除系列',
    'notes.seriesNotEmpty': '请先移动或删除其中的笔记。',
    'notes.seriesExists': '已有同名系列。',
    'notes.changeSeries': '更改系列',
    'notes.thisBook': '本书',
    'notes.export': '导出词汇表',
    'notes.exported': '已保存到 {path}',
    'notes.exportFailed': '导出失败。',
    'notes.suggest': '你可能想记录的名字',
    'notes.scan': '扫描本书',
    'notes.timesSeen': '×{n}',
    'notes.noSuggestions': '没有找到新名字。',
    'history.title': '查词记录',
    'history.kindle': '生成 Kindle 副本',
    'history.kindleHint': '以 Kindle 生词本格式写入 EXPORT/SnDict/Kindle/vocab.db，供为 Kindle 制作的抽认卡工具使用。',
    'history.kindleDone': '已将 {n} 条查词记录保存到 EXPORT/SnDict/Kindle/vocab.db',
    'history.kindleEmpty': '还没有查词记录。',
    'history.kindleFailed': '无法生成副本。',
    'notes.suggestHint': '到本页为止出现、尚未记为笔记的大写名字。',
    'notes.noPage': '无法确定当前页。请重新扫描。',
    'notes.exporting': '正在导出…',
    'notes.exportPartial': '只保存了 {path}，其余的失败了。',
    'files.noAccess': 'SnDict 没有保存文件的权限。请允许其文件访问后重试。',
  },
  zh_TW: {
    'popup.synonyms': '同義詞',
    'popup.ocr': '辨識',
    'popup.notFoundFor': '未找到定義：',
    'popup.close': '關閉',
    'popup.loading': '載入中…',
    'popup.recognizing': '辨識中…',
    'popup.fontSmaller': '縮小文字',
    'popup.fontLarger': '放大文字',
    'popup.pronunciation': '發音',
    'popup.definition': '釋義',
    'popup.thesaurus': '詞庫',
    'popup.antonyms': '反義詞',
    'popup.noThesaurus': '暫無同義詞或反義詞。',
    'popup.lookUp': '查詢',
    'popup.editOcr': '編輯辨識文字',
    'popup.addDefinition': '新增釋義',
    'popup.headword': '詞條',
    'popup.definitionBody': '釋義',
    'popup.save': '儲存',
    'popup.addEmptyError': '請輸入詞條和釋義。',
    'popup.addFailedError': '儲存失敗，請重試。',
    'popup.copy': '複製',
    'popup.copied': '已複製',
    'popup.copyFailed': '複製失敗',
    'popup.maximize': '最大化視窗',
    'popup.restore': '還原視窗',
    'settings.open': '設定',
    'settings.title': '設定',
    'settings.back': '返回',
    'settings.save': '儲存',
    'settings.saved': '設定已儲存',
    'settings.saveFailed': '無法儲存設定',
    'settings.dictionaries': '詞典',
    'settings.moveUp': '上移',
    'settings.moveDown': '下移',
    'settings.enableDict': '啟用',
    'settings.disableDict': '停用',
    'settings.allDisabled': '所有詞典均已關閉——查詢將無結果。',
    'popup.didYouMean': '您是不是要找：',
    'settings.scopeAll': '所有書籍',
    'settings.scopeFolder': '此資料夾：{name}',
    'settings.folderNoList': '此資料夾中的書籍使用主清單。在此儲存即可為該資料夾設定專屬清單。',
    'settings.folderUseMain': '此資料夾改用主清單',
    'settings.formsLabel': '詞形',
    'settings.formsEn': 'EN',
    'settings.formsPt': 'PT',
    'settings.formsOff': '關',
    'settings.formsEnName': '英語',
    'settings.formsPtName': '葡萄牙語',
    'settings.formsOffName': '無',
    'settings.formsHint': 'EN / PT / 關：查不到原詞時，該詞典接受哪種語言的詞形推測（複數、動詞詞尾、附著代名詞、缺少的重音符號）。所有資料夾通用。',
    'settings.sources': '匯入來源檔案',
    'settings.keepSources': '匯入後保留來源檔案',
    'settings.keepSourcesHint': '關閉時，驗證匯入後將刪除側載檔案。',
    'settings.keepPrompt': '索引後在 MyStyle/SnDict/ 資料夾中保留自訂詞典的副本嗎？選擇「刪除」可在詞典建立完成後移除來源檔案。',
    'settings.removeDict': '移除',
    'settings.deleteDictPrompt':
      '要移除此詞典嗎？將刪除其資料庫及任何殘留的來源檔案；重新載入後不會再次出現。',
    'settings.deleteSourcesLeft':
      '詞典已移除，但其來源檔案無法刪除——外掛下次重新載入時可能會再次出現。',
    'settings.export': '匯出詞典',
    'settings.exportFolder': '使用此資料夾',
    'settings.newFolder': '新增資料夾',
    'settings.exportNoSpace': '可用空間不足，無法匯出——未複製任何檔案。',
    'settings.exportPluginDir': '請選擇外掛自身儲存目錄以外的資料夾進行匯出。',
    'settings.exportDone': '匯出完成',
    'settings.restore': '從此處還原',
    'settings.restorePrompt': '要從此備份還原嗎？這將取代您目前的詞典和已儲存的單字。',
    'settings.restoreDone': '已還原',
    'settings.restoreReopen': '請重新開啟外掛以完成',
    'settings.restoreNoBackup': '此資料夾中未找到詞典備份。',
    'settings.restoreSnapshotFailed': '無法建立安全備份——未做任何變更。',
    'common.keep': '保留',
    'common.delete': '刪除',
    'common.cancel': '取消',
    'notes.addNote': '新增筆記',
    'notes.editNote': '編輯',
    'notes.addLine': '新增一行',
    'notes.deletePrompt': '刪除筆記「{word}」及其別名和記錄？',
    'notes.name': '名稱',
    'notes.nicknames': '別名',
    'notes.nicknamesHint': '以逗號分隔',
    'notes.summary': '摘要',
    'notes.type': '類型',
    'notes.typeNone': '無',
    'notes.cat.character': '人物',
    'notes.cat.place': '地點',
    'notes.cat.magic': '魔法',
    'notes.cat.group': '組織',
    'notes.cat.item': '物品',
    'notes.cat.term': '術語',
    'notes.cat.event': '事件',
    'notes.cat.theme': '主題',
    'notes.saveIn': '儲存到',
    'notes.general': '通用',
    'notes.generalHint': '所有書籍',
    'notes.whichSeries': '這本書屬於哪個系列？',
    'notes.newSeries': '新系列',
    'notes.noSeries': '不屬於系列',
    'notes.seriesName': '系列名稱',
    'notes.also': '又名',
    'notes.created': '建立',
    'notes.edited': '摘要已修改',
    'notes.renamedFrom': '由「{name}」改名',
    'notes.page': '第{n}頁',
    'notes.laterLines': '後面頁面的 {n} 條',
    'notes.show': '顯示',
    'notes.goToPage': '前往第{n}頁',
    'notes.line': '記錄',
    'notes.editLine': '編輯記錄',
    'notes.lineHint': '留空即刪除此記錄。',
    'notes.emptyName': '請輸入名稱。',
    'notes.emptyLine': '請輸入內容。',
    'notes.exists': '這裡已有同名筆記。',
    'notes.tooLong': '內容過長，請縮短。',
    'notes.unavailable': '筆記無法使用——已儲存的詞條為唯讀。',
    'notes.notes': '筆記',
    'notes.spoilerShield': '隱藏後面頁面的記錄',
    'notes.spoilerShieldHint': '在本書更後面寫的記錄會被隱藏，點「顯示」可查看。',
    'notes.types': '筆記類型',
    'notes.typesHint': '寫筆記時可選的類型。可以重新命名、排序、隱藏，或新增自己的類型。隱藏的類型仍保留在已有的筆記上。',
    'notes.typeRename': '重新命名',
    'notes.typeHide': '隱藏',
    'notes.typesHidden': '已隱藏：',
    'notes.typeNew': '新類型',
    'notes.typeAdd': '新增',
    'notes.typesReset': '預設類型',
    'notes.findInBook': '在書中尋找',
    'notes.searching': '搜尋中…第{page}/{total}頁',
    'notes.found': '找到 {n} 處',
    'notes.stop': '停止',
    'notes.firstMention': '首次出現：第{n}頁',
    'notes.earlierPages': '前面的頁面',
    'notes.thisPage': '本頁',
    'notes.laterPages': '後面的頁面：{n}',
    'notes.noMentions': '本書中未找到。',
    'notes.noText': '此檔案沒有可搜尋的文字。',
    'notes.morePages': '還有 {n} 頁',
    'notes.more': '還有 {n} 條',
    'notes.noMatches': '沒有符合的筆記。',
    'notes.allSeries': '全部系列',
    'notes.glossary': '詞彙表',
    'notes.search': '搜尋',
    'notes.sortAZ': 'A–Z',
    'notes.sortRecent': '最近',
    'notes.sortFirstPage': '依頁碼',
    'notes.allTypes': '全部',
    'notes.empty': '還沒有筆記。',
    'notes.series': '系列',
    'notes.books': '{n} 本書',
    'notes.noteCount': '{n} 則筆記',
    'notes.rename': '重新命名',
    'notes.deleteSeries': '刪除系列',
    'notes.seriesNotEmpty': '請先移動或刪除其中的筆記。',
    'notes.seriesExists': '已有同名系列。',
    'notes.changeSeries': '變更系列',
    'notes.thisBook': '本書',
    'notes.export': '匯出詞彙表',
    'notes.exported': '已儲存到 {path}',
    'notes.exportFailed': '匯出失敗。',
    'notes.suggest': '你可能想記錄的名字',
    'notes.scan': '掃描本書',
    'notes.timesSeen': '×{n}',
    'notes.noSuggestions': '沒有找到新名字。',
    'history.title': '查詞記錄',
    'history.kindle': '產生 Kindle 副本',
    'history.kindleHint': '以 Kindle 生詞本格式寫入 EXPORT/SnDict/Kindle/vocab.db，供為 Kindle 製作的單字卡工具使用。',
    'history.kindleDone': '已將 {n} 筆查詞記錄儲存到 EXPORT/SnDict/Kindle/vocab.db',
    'history.kindleEmpty': '還沒有查詞記錄。',
    'history.kindleFailed': '無法產生副本。',
    'notes.suggestHint': '到本頁為止出現、尚未記為筆記的大寫名字。',
    'notes.noPage': '無法確定目前的頁面。請重新掃描。',
    'notes.exporting': '正在匯出…',
    'notes.exportPartial': '只儲存了 {path}，其餘的失敗了。',
    'files.noAccess': 'SnDict 沒有儲存檔案的權限。請允許其檔案存取後重試。',
  },
  ja: {
    'popup.synonyms': '類義語',
    'popup.ocr': 'OCR',
    'popup.notFoundFor': '定義が見つかりません：',
    'popup.close': '閉じる',
    'popup.loading': '読み込み中…',
    'popup.recognizing': '認識中…',
    'popup.fontSmaller': '文字を小さく',
    'popup.fontLarger': '文字を大きく',
    'popup.pronunciation': '発音',
    'popup.definition': '定義',
    'popup.thesaurus': '類語',
    'popup.antonyms': '対義語',
    'popup.noThesaurus': '同義語・対義語はありません。',
    'popup.lookUp': '検索',
    'popup.editOcr': '認識テキストを編集',
    'popup.addDefinition': '定義を追加',
    'popup.headword': '見出し語',
    'popup.definitionBody': '定義',
    'popup.save': '保存',
    'popup.addEmptyError': '見出し語と定義を入力してください。',
    'popup.addFailedError': '保存できませんでした。もう一度お試しください。',
    'popup.copy': 'コピー',
    'popup.copied': 'コピーしました',
    'popup.copyFailed': 'コピーできませんでした',
    'popup.maximize': 'ウィンドウを最大化',
    'popup.restore': 'ウィンドウを元のサイズに戻す',
    'settings.open': '設定',
    'settings.title': '設定',
    'settings.back': '戻る',
    'settings.save': '保存',
    'settings.saved': '設定を保存しました',
    'settings.saveFailed': '設定を保存できませんでした',
    'settings.dictionaries': '辞書',
    'settings.moveUp': '上へ',
    'settings.moveDown': '下へ',
    'settings.enableDict': '有効',
    'settings.disableDict': '無効',
    'settings.allDisabled': 'すべての辞書がオフです — 検索結果は表示されません。',
    'popup.didYouMean': 'もしかして：',
    'settings.scopeAll': 'すべての本',
    'settings.scopeFolder': 'このフォルダ：{name}',
    'settings.folderNoList': 'このフォルダの本はメインのリストを使います。ここで保存すると、このフォルダ専用のリストになります。',
    'settings.folderUseMain': 'このフォルダでメインのリストを使う',
    'settings.formsLabel': '語形',
    'settings.formsEn': 'EN',
    'settings.formsPt': 'PT',
    'settings.formsOff': 'オフ',
    'settings.formsEnName': '英語',
    'settings.formsPtName': 'ポルトガル語',
    'settings.formsOffName': 'なし',
    'settings.formsHint': 'EN / PT / オフ：語がそのままでは見つからないとき、その辞書で試す語形の推測（複数形、動詞の活用語尾、接語代名詞、アクセント記号の欠落）。すべてのフォルダで共通です。',
    'settings.sources': 'インポート元ファイル',
    'settings.keepSources': 'インポート後に元ファイルを残す',
    'settings.keepSourcesHint':
      'オフの場合、検証済みのインポート後にサイドロードファイルを削除します。',
    'settings.keepPrompt':
      'インデックス作成後、MyStyle/SnDict/ フォルダーにカスタム辞書のコピーを残しますか？「削除」を選ぶと辞書の構築後に元のファイルを削除します。',
    'settings.removeDict': '削除',
    'settings.deleteDictPrompt':
      'この辞書を削除しますか？データベースと残っている元ファイルが削除され、再読み込みしても再表示されません。',
    'settings.deleteSourcesLeft':
      '辞書を削除しましたが、元ファイルは削除できませんでした — 次回プラグインの再読み込み時に再表示される場合があります。',
    'settings.export': '辞書をエクスポート',
    'settings.exportFolder': 'このフォルダを使う',
    'settings.newFolder': '新しいフォルダ',
    'settings.exportNoSpace': '空き容量が足りません — 何もコピーされませんでした。',
    'settings.exportPluginDir': 'プラグイン自身の保存先以外のフォルダを選んでエクスポートしてください。',
    'settings.exportDone': 'エクスポート完了',
    'settings.restore': 'ここから復元',
    'settings.restorePrompt':
      'このバックアップから復元しますか？現在の辞書と保存した単語が置き換えられます。',
    'settings.restoreDone': '復元しました',
    'settings.restoreReopen': 'プラグインを開き直して完了してください',
    'settings.restoreNoBackup': 'このフォルダに辞書のバックアップが見つかりません。',
    'settings.restoreSnapshotFailed': '安全バックアップを作成できませんでした。変更はありません。',
    'common.keep': '残す',
    'common.delete': '削除',
    'common.cancel': 'キャンセル',
    'notes.addNote': 'メモを追加',
    'notes.editNote': '編集',
    'notes.addLine': '行を追加',
    'notes.deletePrompt': 'メモ「{word}」を別名と記録ごと削除しますか？',
    'notes.name': '名前',
    'notes.nicknames': '別名',
    'notes.nicknamesHint': 'カンマで区切る',
    'notes.summary': '概要',
    'notes.type': '種類',
    'notes.typeNone': 'なし',
    'notes.cat.character': '人物',
    'notes.cat.place': '場所',
    'notes.cat.magic': '魔法',
    'notes.cat.group': '組織',
    'notes.cat.item': 'アイテム',
    'notes.cat.term': '用語',
    'notes.cat.event': '出来事',
    'notes.cat.theme': 'テーマ',
    'notes.saveIn': '保存先',
    'notes.general': '共通',
    'notes.generalHint': 'すべての本',
    'notes.whichSeries': 'この本はどのシリーズですか？',
    'notes.newSeries': '新しいシリーズ',
    'notes.noSeries': 'シリーズなし',
    'notes.seriesName': 'シリーズ名',
    'notes.also': '別名',
    'notes.created': '作成',
    'notes.edited': '概要を編集',
    'notes.renamedFrom': '「{name}」から名前を変更',
    'notes.page': '{n}ページ',
    'notes.laterLines': '後のページの{n}件',
    'notes.show': '表示',
    'notes.goToPage': '{n}ページへ移動',
    'notes.line': '記録',
    'notes.editLine': '記録を編集',
    'notes.lineHint': '空にすると記録を削除します。',
    'notes.emptyName': '名前を入力してください。',
    'notes.emptyLine': 'テキストを入力してください。',
    'notes.exists': '同じ名前のメモがすでにあります。',
    'notes.tooLong': '長すぎます。短くしてください。',
    'notes.unavailable': 'メモは使用できません。保存した語は読み取り専用です。',
    'notes.notes': 'メモ',
    'notes.spoilerShield': '後のページの記録を隠す',
    'notes.spoilerShieldHint': 'この本の先のページで書いた記録は「表示」をタップするまで隠れます。',
    'notes.types': 'ノートの種類',
    'notes.typesHint': 'ノートを書くときに選べる種類です。名前の変更、並べ替え、非表示、独自の種類の追加ができます。非表示にした種類も、その種類のノートには残ります。',
    'notes.typeRename': '名前を変更',
    'notes.typeHide': '非表示',
    'notes.typesHidden': '非表示：',
    'notes.typeNew': '新しい種類',
    'notes.typeAdd': '追加',
    'notes.typesReset': '既定の種類',
    'notes.findInBook': '本の中を検索',
    'notes.searching': '検索中… {page}/{total}ページ',
    'notes.found': '{n}件',
    'notes.stop': '中止',
    'notes.firstMention': '初出：{n}ページ',
    'notes.earlierPages': '前のページ',
    'notes.thisPage': 'このページ',
    'notes.laterPages': '後のページ：{n}',
    'notes.noMentions': 'この本には見つかりません。',
    'notes.noText': 'このファイルには検索できるテキストがありません。',
    'notes.morePages': 'ほか {n} ページ',
    'notes.more': 'ほか {n} 件',
    'notes.noMatches': '一致するメモはありません。',
    'notes.allSeries': 'すべてのシリーズ',
    'notes.glossary': '用語集',
    'notes.search': '検索',
    'notes.sortAZ': 'A–Z',
    'notes.sortRecent': '最近',
    'notes.sortFirstPage': 'ページ順',
    'notes.allTypes': 'すべて',
    'notes.empty': 'まだメモはありません。',
    'notes.series': 'シリーズ',
    'notes.books': '{n}冊',
    'notes.noteCount': 'メモ{n}件',
    'notes.rename': '名前を変更',
    'notes.deleteSeries': 'シリーズを削除',
    'notes.seriesNotEmpty': '先にメモを移動または削除してください。',
    'notes.seriesExists': '同じ名前のシリーズがすでにあります。',
    'notes.changeSeries': 'シリーズを変更',
    'notes.thisBook': 'この本',
    'notes.export': '用語集を書き出す',
    'notes.exported': '{path} に保存しました',
    'notes.exportFailed': '書き出せませんでした。',
    'notes.suggest': 'メモしたい名前の候補',
    'notes.scan': 'この本をスキャン',
    'notes.timesSeen': '×{n}',
    'notes.noSuggestions': '新しい名前は見つかりませんでした。',
    'history.title': '検索履歴',
    'history.kindle': 'Kindle 形式のコピーを作成',
    'history.kindleHint': 'Kindle の単語帳形式で EXPORT/SnDict/Kindle/vocab.db に書き出します。Kindle 用の単語カードツールで使えます。',
    'history.kindleDone': '{n} 件の検索を EXPORT/SnDict/Kindle/vocab.db に保存しました',
    'history.kindleEmpty': 'まだ検索履歴がありません。',
    'history.kindleFailed': 'コピーを作成できませんでした。',
    'notes.suggestHint': 'このページまでに出てきた、まだメモにしていない大文字の名前。',
    'notes.noPage': '現在のページがわかりませんでした。もう一度スキャンしてください。',
    'notes.exporting': '書き出し中…',
    'notes.exportPartial': '{path} だけ保存しました。残りは失敗しました。',
    'files.noAccess': 'SnDict にはファイルを保存する権限がありません。ファイルへのアクセスを許可してから、もう一度お試しください。',
  },
  th: {
    'popup.synonyms': 'คำพ้องความหมาย',
    'popup.ocr': 'OCR',
    'popup.notFoundFor': 'ไม่พบคำจำกัดความสำหรับ',
    'popup.close': 'ปิด',
    'popup.loading': 'กำลังโหลด…',
    'popup.recognizing': 'กำลังรู้จำ…',
    'popup.fontSmaller': 'ลดขนาดตัวอักษร',
    'popup.fontLarger': 'เพิ่มขนาดตัวอักษร',
    'popup.pronunciation': 'การออกเสียง',
    'popup.definition': 'คำจำกัดความ',
    'popup.thesaurus': 'อรรถาภิธาน',
    'popup.antonyms': 'คำตรงข้าม',
    'popup.noThesaurus': 'ไม่มีคำพ้องหรือคำตรงข้าม',
    'popup.lookUp': 'ค้นหา',
    'popup.editOcr': 'แก้ไขข้อความที่รู้จำ',
    'popup.addDefinition': 'เพิ่มคำจำกัดความ',
    'popup.headword': 'คำหลัก',
    'popup.definitionBody': 'คำจำกัดความ',
    'popup.save': 'บันทึก',
    'popup.addEmptyError': 'กรุณาใส่คำหลักและคำจำกัดความ',
    'popup.addFailedError': 'บันทึกไม่สำเร็จ โปรดลองอีกครั้ง',
    'popup.copy': 'คัดลอก',
    'popup.copied': 'คัดลอกแล้ว',
    'popup.copyFailed': 'คัดลอกไม่ได้',
    'popup.maximize': 'ขยายหน้าต่าง',
    'popup.restore': 'คืนขนาดหน้าต่าง',
    'settings.open': 'การตั้งค่า',
    'settings.title': 'การตั้งค่า',
    'settings.back': 'ย้อนกลับ',
    'settings.save': 'บันทึก',
    'settings.saved': 'บันทึกการตั้งค่าแล้ว',
    'settings.saveFailed': 'บันทึกการตั้งค่าไม่ได้',
    'settings.dictionaries': 'พจนานุกรม',
    'settings.moveUp': 'เลื่อนขึ้น',
    'settings.moveDown': 'เลื่อนลง',
    'settings.enableDict': 'เปิด',
    'settings.disableDict': 'ปิด',
    'settings.allDisabled': 'ปิดพจนานุกรมทั้งหมดแล้ว — การค้นหาจะไม่มีผลลัพธ์',
    'popup.didYouMean': 'หมายถึง:',
    'settings.scopeAll': 'หนังสือทุกเล่ม',
    'settings.scopeFolder': 'โฟลเดอร์นี้: {name}',
    'settings.folderNoList': 'หนังสือในโฟลเดอร์นี้ใช้รายการหลัก บันทึกที่นี่เพื่อให้โฟลเดอร์มีรายการของตัวเอง',
    'settings.folderUseMain': 'ใช้รายการหลักในโฟลเดอร์นี้',
    'settings.formsLabel': 'รูปคำ',
    'settings.formsEn': 'EN',
    'settings.formsPt': 'PT',
    'settings.formsOff': 'ปิด',
    'settings.formsEnName': 'อังกฤษ',
    'settings.formsPtName': 'โปรตุเกส',
    'settings.formsOffName': 'ไม่มี',
    'settings.formsHint': 'EN / PT / ปิด: การเดารูปคำที่พจนานุกรมได้รับเมื่อไม่พบคำตามที่เขียน (พหูพจน์ ท้ายคำกริยา สรรพนามที่ติดกับคำกริยา เครื่องหมายเน้นเสียงที่หายไป) ใช้เหมือนกันทุกโฟลเดอร์',
    'settings.sources': 'ไฟล์ต้นทางการนำเข้า',
    'settings.keepSources': 'เก็บไฟล์ต้นทางหลังการนำเข้า',
    'settings.keepSourcesHint':
      'เมื่อปิด ระบบจะลบไฟล์ที่ไซด์โหลดหลังการนำเข้าที่ตรวจสอบแล้ว',
    'settings.keepPrompt':
      'เก็บสำเนาพจนานุกรมที่กำหนดเองไว้ในโฟลเดอร์ MyStyle/SnDict/ หลังการทำดัชนีหรือไม่? เลือกลบเพื่อลบไฟล์ต้นฉบับเมื่อสร้างพจนานุกรมเสร็จ',
    'settings.removeDict': 'ลบออก',
    'settings.deleteDictPrompt':
      'ลบพจนานุกรมนี้หรือไม่? ฐานข้อมูลและไฟล์ต้นทางที่เหลือจะถูกลบ และจะไม่ปรากฏอีกเมื่อโหลดใหม่',
    'settings.deleteSourcesLeft':
      'ลบพจนานุกรมแล้ว แต่ไม่สามารถลบไฟล์ต้นทางได้ — อาจปรากฏอีกครั้งเมื่อปลั๊กอินโหลดใหม่ครั้งถัดไป',
    'settings.export': 'ส่งออกพจนานุกรม',
    'settings.exportFolder': 'ใช้โฟลเดอร์นี้',
    'settings.newFolder': 'โฟลเดอร์ใหม่',
    'settings.exportNoSpace': 'พื้นที่ว่างไม่พอสำหรับการส่งออก — ไม่มีการคัดลอกไฟล์ใด',
    'settings.exportPluginDir': 'เลือกโฟลเดอร์ที่อยู่นอกพื้นที่จัดเก็บของปลั๊กอินเองเพื่อส่งออก',
    'settings.exportDone': 'ส่งออกเสร็จสิ้น',
    'settings.restore': 'กู้คืนจากที่นี่',
    'settings.restorePrompt':
      'กู้คืนจากข้อมูลสำรองนี้หรือไม่? การดำเนินการนี้จะแทนที่พจนานุกรมและคำที่บันทึกไว้ของคุณ',
    'settings.restoreDone': 'กู้คืนแล้ว',
    'settings.restoreReopen': 'เปิดปลั๊กอินใหม่เพื่อให้เสร็จสมบูรณ์',
    'settings.restoreNoBackup': 'ไม่พบข้อมูลสำรองพจนานุกรมในโฟลเดอร์นี้',
    'settings.restoreSnapshotFailed': 'สร้างข้อมูลสำรองนิรภัยไม่ได้ — ไม่มีการเปลี่ยนแปลง',
    'common.keep': 'เก็บ',
    'common.delete': 'ลบ',
    'common.cancel': 'ยกเลิก',
    'notes.addNote': 'เพิ่มบันทึก',
    'notes.editNote': 'แก้ไข',
    'notes.addLine': 'เพิ่มบรรทัด',
    'notes.deletePrompt': 'ลบบันทึก "{word}" พร้อมชื่อเล่นและบรรทัดทั้งหมดหรือไม่?',
    'notes.name': 'ชื่อ',
    'notes.nicknames': 'ชื่อเล่น',
    'notes.nicknamesHint': 'คั่นด้วยเครื่องหมายจุลภาค',
    'notes.summary': 'สรุป',
    'notes.type': 'ประเภท',
    'notes.typeNone': 'ไม่มี',
    'notes.cat.character': 'ตัวละคร',
    'notes.cat.place': 'สถานที่',
    'notes.cat.magic': 'เวทมนตร์',
    'notes.cat.group': 'กลุ่ม',
    'notes.cat.item': 'สิ่งของ',
    'notes.cat.term': 'คำศัพท์',
    'notes.cat.event': 'เหตุการณ์',
    'notes.cat.theme': 'ธีม',
    'notes.saveIn': 'บันทึกใน',
    'notes.general': 'ทั่วไป',
    'notes.generalHint': 'ทุกเล่ม',
    'notes.whichSeries': 'หนังสือเล่มนี้อยู่ในชุดไหน?',
    'notes.newSeries': 'ชุดใหม่',
    'notes.noSeries': 'ไม่มีชุด',
    'notes.seriesName': 'ชื่อชุด',
    'notes.also': 'หรือ',
    'notes.created': 'สร้าง',
    'notes.edited': 'แก้ไขสรุป',
    'notes.renamedFrom': 'เปลี่ยนชื่อจาก {name}',
    'notes.page': 'หน้า {n}',
    'notes.laterLines': '{n} รายการจากหน้าถัดไป',
    'notes.show': 'แสดง',
    'notes.goToPage': 'ไปที่หน้า {n}',
    'notes.line': 'บรรทัด',
    'notes.editLine': 'แก้ไขบรรทัด',
    'notes.lineHint': 'เว้นว่างไว้เพื่อลบบรรทัดนี้',
    'notes.emptyName': 'กรุณาใส่ชื่อ',
    'notes.emptyLine': 'กรุณาใส่ข้อความ',
    'notes.exists': 'มีบันทึกชื่อนี้อยู่แล้ว',
    'notes.tooLong': 'ยาวเกินไป กรุณาย่อให้สั้นลง',
    'notes.unavailable': 'ใช้บันทึกไม่ได้ คำที่บันทึกไว้อ่านได้อย่างเดียว',
    'notes.notes': 'บันทึก',
    'notes.spoilerShield': 'ซ่อนบรรทัดจากหน้าถัดไป',
    'notes.spoilerShieldHint': 'บรรทัดที่เขียนไว้ในหน้าถัดไปของเล่มนี้จะซ่อนไว้จนกว่าจะแตะ แสดง',
    'notes.types': 'ประเภทบันทึก',
    'notes.typesHint': 'ประเภทที่เลือกได้เมื่อเขียนบันทึก เปลี่ยนชื่อ เรียงลำดับ ซ่อน หรือเพิ่มประเภทของคุณเองได้ ประเภทที่ซ่อนยังคงอยู่ในบันทึกที่มีประเภทนั้น',
    'notes.typeRename': 'เปลี่ยนชื่อ',
    'notes.typeHide': 'ซ่อน',
    'notes.typesHidden': 'ที่ซ่อนไว้:',
    'notes.typeNew': 'ประเภทใหม่',
    'notes.typeAdd': 'เพิ่ม',
    'notes.typesReset': 'ประเภทเริ่มต้น',
    'notes.findInBook': 'ค้นหาในหนังสือ',
    'notes.searching': 'กำลังค้นหา… หน้า {page}/{total}',
    'notes.found': 'พบ {n} แห่ง',
    'notes.stop': 'หยุด',
    'notes.firstMention': 'ปรากฏครั้งแรก: หน้า {n}',
    'notes.earlierPages': 'หน้าก่อนหน้า',
    'notes.thisPage': 'หน้านี้',
    'notes.laterPages': 'หน้าถัดไป: {n}',
    'notes.noMentions': 'ไม่พบในหนังสือเล่มนี้',
    'notes.noText': 'ไฟล์นี้ไม่มีข้อความที่ค้นหาได้',
    'notes.morePages': 'อีก {n} หน้า',
    'notes.more': 'อีก {n} รายการ',
    'notes.noMatches': 'ไม่มีบันทึกที่ตรงกัน',
    'notes.allSeries': 'ทุกชุด',
    'notes.glossary': 'อภิธานศัพท์',
    'notes.search': 'ค้นหา',
    'notes.sortAZ': 'ก–ฮ',
    'notes.sortRecent': 'ล่าสุด',
    'notes.sortFirstPage': 'ตามหน้า',
    'notes.allTypes': 'ทั้งหมด',
    'notes.empty': 'ยังไม่มีบันทึก',
    'notes.series': 'ชุด',
    'notes.books': '{n} เล่ม',
    'notes.noteCount': '{n} บันทึก',
    'notes.rename': 'เปลี่ยนชื่อ',
    'notes.deleteSeries': 'ลบชุด',
    'notes.seriesNotEmpty': 'ย้ายหรือลบบันทึกในชุดนี้ก่อน',
    'notes.seriesExists': 'มีชุดชื่อนี้อยู่แล้ว',
    'notes.changeSeries': 'เปลี่ยนชุด',
    'notes.thisBook': 'เล่มนี้',
    'notes.export': 'ส่งออกอภิธานศัพท์',
    'notes.exported': 'บันทึกไปที่ {path} แล้ว',
    'notes.exportFailed': 'ส่งออกไม่สำเร็จ',
    'notes.suggest': 'ชื่อที่คุณอาจอยากบันทึก',
    'notes.scan': 'สแกนหนังสือเล่มนี้',
    'notes.timesSeen': '×{n}',
    'notes.noSuggestions': 'ไม่พบชื่อใหม่',
    'history.title': 'ประวัติการค้นหาคำ',
    'history.kindle': 'สร้างสำเนาแบบ Kindle',
    'history.kindleHint': 'เขียน EXPORT/SnDict/Kindle/vocab.db ในรูปแบบ Vocabulary Builder ของ Kindle สำหรับเครื่องมือบัตรคำที่ทำมาสำหรับ Kindle',
    'history.kindleDone': 'บันทึกการค้นหา {n} รายการไปที่ EXPORT/SnDict/Kindle/vocab.db แล้ว',
    'history.kindleEmpty': 'ยังไม่มีประวัติการค้นหา',
    'history.kindleFailed': 'สร้างสำเนาไม่ได้',
    'notes.suggestHint': 'ชื่อที่ขึ้นต้นด้วยตัวพิมพ์ใหญ่จากหน้าที่อ่านมาถึงหน้านี้ ซึ่งยังไม่ได้จดเป็นโน้ต',
    'notes.noPage': 'ไม่ทราบว่าคุณอยู่หน้าไหน สแกนอีกครั้ง',
    'notes.exporting': 'กำลังส่งออก…',
    'notes.exportPartial': 'บันทึกได้เพียง {path} ส่วนที่เหลือไม่สำเร็จ',
    'files.noAccess': 'SnDict ไม่ได้รับอนุญาตให้บันทึกไฟล์ โปรดอนุญาตการเข้าถึงไฟล์ แล้วลองอีกครั้ง',
  },
  nl: {
    'popup.synonyms': 'Synoniemen',
    'popup.ocr': 'OCR',
    'popup.notFoundFor': 'Geen definitie gevonden voor',
    'popup.close': 'Sluiten',
    'popup.loading': 'Bezig met laden…',
    'popup.recognizing': 'Bezig met herkennen…',
    'popup.fontSmaller': 'Tekst verkleinen',
    'popup.fontLarger': 'Tekst vergroten',
    'popup.pronunciation': 'Uitspraak',
    'popup.definition': 'Definitie',
    'popup.thesaurus': 'Thesaurus',
    'popup.antonyms': 'Antoniemen',
    'popup.noThesaurus': 'Geen synoniemen of antoniemen beschikbaar.',
    'popup.lookUp': 'Opzoeken',
    'popup.editOcr': 'Herkende tekst bewerken',
    'popup.addDefinition': 'Definitie toevoegen',
    'popup.headword': 'Trefwoord',
    'popup.definitionBody': 'Definitie',
    'popup.save': 'Opslaan',
    'popup.addEmptyError': 'Voer een trefwoord en een definitie in.',
    'popup.addFailedError': 'Opslaan mislukt — probeer opnieuw.',
    'popup.copy': 'Kopiëren',
    'popup.copied': 'Gekopieerd',
    'popup.copyFailed': 'Kopiëren mislukt',
    'popup.maximize': 'Venster maximaliseren',
    'popup.restore': 'Venster herstellen',
    'settings.open': 'Instellingen',
    'settings.title': 'Instellingen',
    'settings.back': 'Terug',
    'settings.save': 'Opslaan',
    'settings.saved': 'Instellingen opgeslagen',
    'settings.saveFailed': 'Kan instellingen niet opslaan',
    'settings.dictionaries': 'Woordenboeken',
    'settings.moveUp': 'Omhoog',
    'settings.moveDown': 'Omlaag',
    'settings.enableDict': 'Inschakelen',
    'settings.disableDict': 'Uitschakelen',
    'settings.allDisabled':
      'Alle woordenboeken zijn uit — zoekopdrachten geven niets terug.',
    'popup.didYouMean': 'Bedoelde u:',
    'settings.scopeAll': 'Elk boek',
    'settings.scopeFolder': 'Deze map: {name}',
    'settings.folderNoList': 'Boeken in deze map gebruiken de hoofdlijst. Sla hier op om de map een eigen lijst te geven.',
    'settings.folderUseMain': 'Hoofdlijst gebruiken in deze map',
    'settings.formsLabel': 'Woordvormen',
    'settings.formsEn': 'EN',
    'settings.formsPt': 'PT',
    'settings.formsOff': 'Uit',
    'settings.formsEnName': 'Engels',
    'settings.formsPtName': 'Portugees',
    'settings.formsOffName': 'geen',
    'settings.formsHint': 'EN / PT / Uit: welke woordvormen een woordenboek probeert als een woord niet letterlijk gevonden wordt (meervouden, werkwoordsuitgangen, aangehechte voornaamwoorden, ontbrekende accenten). Hetzelfde in elke map.',
    'settings.sources': 'Importbronnen',
    'settings.keepSources': 'Bronbestanden behouden na import',
    'settings.keepSourcesHint':
      'Indien uit, worden gesideloade bestanden na een geverifieerde import verwijderd.',
    'settings.keepPrompt':
      'Een kopie van je aangepaste woordenboek in MyStyle/SnDict/ bewaren na het indexeren? Kies Verwijderen om het bronbestand te wissen zodra het woordenboek is gebouwd.',
    'settings.removeDict': 'Verwijderen',
    'settings.deleteDictPrompt':
      'Dit woordenboek verwijderen? De database en eventuele resterende bronbestanden worden gewist; het komt na opnieuw laden niet terug.',
    'settings.deleteSourcesLeft':
      'Woordenboek verwijderd, maar de bronbestanden konden niet worden gewist — het kan terugkomen wanneer de plug-in opnieuw wordt geladen.',
    'settings.export': 'Woordenboeken exporteren',
    'settings.exportFolder': 'Deze map gebruiken',
    'settings.newFolder': 'Nieuwe map',
    'settings.exportNoSpace':
      'Onvoldoende vrije ruimte om te exporteren — er is niets gekopieerd.',
    'settings.exportPluginDir':
      'Kies een map buiten de eigen opslag van de plug-in om naar te exporteren.',
    'settings.exportDone': 'Export voltooid',
    'settings.restore': 'Vanaf hier herstellen',
    'settings.restorePrompt':
      'Herstellen vanaf deze back-up? Dit vervangt je huidige woordenboeken en opgeslagen woorden.',
    'settings.restoreDone': 'Hersteld',
    'settings.restoreReopen': 'open de plug-in opnieuw om te voltooien',
    'settings.restoreNoBackup': 'Geen woordenboekback-ups in deze map gevonden.',
    'settings.restoreSnapshotFailed': 'Kon geen veiligheidsback-up maken — er is niets gewijzigd.',
    'common.keep': 'Behouden',
    'common.delete': 'Verwijderen',
    'common.cancel': 'Annuleren',
    'notes.addNote': 'Notitie toevoegen',
    'notes.editNote': 'Bewerken',
    'notes.addLine': 'Regel toevoegen',
    'notes.deletePrompt': 'De notitie "{word}" met bijnamen en regels verwijderen?',
    'notes.name': 'Naam',
    'notes.nicknames': 'Bijnamen',
    'notes.nicknamesHint': "Scheiden met komma's",
    'notes.summary': 'Samenvatting',
    'notes.type': 'Soort',
    'notes.typeNone': 'Geen',
    'notes.cat.character': 'Personage',
    'notes.cat.place': 'Plaats',
    'notes.cat.magic': 'Magie',
    'notes.cat.group': 'Groep',
    'notes.cat.item': 'Voorwerp',
    'notes.cat.term': 'Begrip',
    'notes.cat.event': 'Gebeurtenis',
    'notes.cat.theme': 'Thema',
    'notes.saveIn': 'Opslaan in',
    'notes.general': 'Algemeen',
    'notes.generalHint': 'elk boek',
    'notes.whichSeries': 'Bij welke serie hoort dit boek?',
    'notes.newSeries': 'Nieuwe serie',
    'notes.noSeries': 'Geen serie',
    'notes.seriesName': 'Naam van de serie',
    'notes.also': 'Ook',
    'notes.created': 'Aangemaakt',
    'notes.edited': 'Samenvatting bewerkt',
    'notes.renamedFrom': 'Hernoemd van {name}',
    'notes.page': 'p. {n}',
    'notes.laterLines': "{n} van latere pagina's",
    'notes.show': 'Tonen',
    'notes.goToPage': 'Ga naar pagina {n}',
    'notes.line': 'Regel',
    'notes.editLine': 'Regel bewerken',
    'notes.lineHint': 'Laat leeg om de regel te verwijderen.',
    'notes.emptyName': 'Voer een naam in.',
    'notes.emptyLine': 'Voer tekst in.',
    'notes.exists': 'Er is hier al een notitie met deze naam.',
    'notes.tooLong': 'Te lang — maak het korter.',
    'notes.unavailable': 'Notities zijn niet beschikbaar — opgeslagen woorden zijn alleen-lezen.',
    'notes.notes': 'Notities',
    'notes.spoilerShield': "Regels van latere pagina's verbergen",
    'notes.spoilerShieldHint': 'Regels die je verderop in dit boek schreef, blijven verborgen tot je op Tonen tikt.',
    'notes.types': 'Notitietypen',
    'notes.typesHint': 'De typen die je kunt kiezen bij een notitie. Hernoem, verplaats of verberg ze, of voeg je eigen typen toe. Een verborgen type blijft staan bij de notities die het hebben.',
    'notes.typeRename': 'Hernoemen',
    'notes.typeHide': 'Verbergen',
    'notes.typesHidden': 'Verborgen:',
    'notes.typeNew': 'Nieuw type',
    'notes.typeAdd': 'Toevoegen',
    'notes.typesReset': 'Standaardtypen',
    'notes.findInBook': 'Zoeken in boek',
    'notes.searching': 'Zoeken… p. {page} van {total}',
    'notes.found': '{n} gevonden',
    'notes.stop': 'Stoppen',
    'notes.firstMention': 'Eerste vermelding: p. {n}',
    'notes.earlierPages': "Eerdere pagina's",
    'notes.thisPage': 'Deze pagina',
    'notes.laterPages': "Latere pagina's: {n}",
    'notes.noMentions': 'Niet gevonden in dit boek.',
    'notes.noText': 'Dit bestand heeft geen doorzoekbare tekst.',
    'notes.morePages': "Nog {n} pagina's",
    'notes.more': 'Nog {n}',
    'notes.noMatches': 'Geen overeenkomende notities.',
    'notes.allSeries': 'Alle series',
    'notes.glossary': 'Woordenlijst',
    'notes.search': 'Zoeken',
    'notes.sortAZ': 'A–Z',
    'notes.sortRecent': 'Recent',
    'notes.sortFirstPage': 'Op pagina',
    'notes.allTypes': 'Alle',
    'notes.empty': 'Nog geen notities.',
    'notes.series': 'Series',
    'notes.books': '{n} boeken',
    'notes.noteCount': '{n} notities',
    'notes.rename': 'Hernoemen',
    'notes.deleteSeries': 'Serie verwijderen',
    'notes.seriesNotEmpty': 'Verplaats of verwijder eerst de notities.',
    'notes.seriesExists': 'Er bestaat al een serie met deze naam.',
    'notes.changeSeries': 'Serie wijzigen',
    'notes.thisBook': 'Dit boek',
    'notes.export': 'Woordenlijst exporteren',
    'notes.exported': 'Opgeslagen in {path}',
    'notes.exportFailed': 'Exporteren mislukt.',
    'notes.suggest': 'Namen die je misschien wilt noteren',
    'notes.scan': 'Dit boek scannen',
    'notes.timesSeen': '×{n}',
    'notes.noSuggestions': 'Geen nieuwe namen gevonden.',
    'history.title': 'Opzoekgeschiedenis',
    'history.kindle': 'Kindle-kopie maken',
    'history.kindleHint': 'Schrijft EXPORT/SnDict/Kindle/vocab.db in het formaat van de Kindle-woordenschatbouwer, voor flashcardtools die voor de Kindle zijn gemaakt.',
    'history.kindleDone': '{n} opzoekingen opgeslagen in EXPORT/SnDict/Kindle/vocab.db',
    'history.kindleEmpty': 'Nog geen opzoekingen.',
    'history.kindleFailed': 'Kon de kopie niet maken.',
    'notes.suggestHint': "Namen met een hoofdletter uit de pagina's tot en met deze, die nog geen notitie zijn.",
    'notes.noPage': 'Kon niet zien op welke pagina je bent. Scan opnieuw.',
    'notes.exporting': 'Exporteren…',
    'notes.exportPartial': 'Alleen {path} is opgeslagen; de rest is mislukt.',
    'files.noAccess': 'SnDict mag geen bestanden opslaan. Geef toegang tot bestanden en probeer het opnieuw.',
  },
  de: {
    'popup.synonyms': 'Synonyme',
    'popup.ocr': 'OCR',
    'popup.notFoundFor': 'Keine Definition gefunden für',
    'popup.close': 'Schließen',
    'popup.loading': 'Wird geladen…',
    'popup.recognizing': 'Wird erkannt…',
    'popup.fontSmaller': 'Schrift verkleinern',
    'popup.fontLarger': 'Schrift vergrößern',
    'popup.pronunciation': 'Aussprache',
    'popup.definition': 'Definition',
    'popup.thesaurus': 'Thesaurus',
    'popup.antonyms': 'Antonyme',
    'popup.noThesaurus': 'Keine Synonyme oder Antonyme verfügbar.',
    'popup.lookUp': 'Nachschlagen',
    'popup.editOcr': 'Erkannten Text bearbeiten',
    'popup.addDefinition': 'Definition hinzufügen',
    'popup.headword': 'Stichwort',
    'popup.definitionBody': 'Definition',
    'popup.save': 'Speichern',
    'popup.addEmptyError': 'Bitte Stichwort und Definition eingeben.',
    'popup.addFailedError': 'Speichern fehlgeschlagen — bitte erneut versuchen.',
    'popup.copy': 'Kopieren',
    'popup.copied': 'Kopiert',
    'popup.copyFailed': 'Kopieren fehlgeschlagen',
    'popup.maximize': 'Fenster maximieren',
    'popup.restore': 'Fenster wiederherstellen',
    'settings.open': 'Einstellungen',
    'settings.title': 'Einstellungen',
    'settings.back': 'Zurück',
    'settings.save': 'Speichern',
    'settings.saved': 'Einstellungen gespeichert',
    'settings.saveFailed': 'Einstellungen konnten nicht gespeichert werden',
    'settings.dictionaries': 'Wörterbücher',
    'settings.moveUp': 'Nach oben',
    'settings.moveDown': 'Nach unten',
    'settings.enableDict': 'Aktivieren',
    'settings.disableDict': 'Deaktivieren',
    'settings.allDisabled':
      'Alle Wörterbücher sind aus — Suchen liefern nichts.',
    'popup.didYouMean': 'Meinten Sie:',
    'settings.scopeAll': 'Jedes Buch',
    'settings.scopeFolder': 'Dieser Ordner: {name}',
    'settings.folderNoList': 'Bücher in diesem Ordner nutzen die Hauptliste. Hier speichern, um dem Ordner eine eigene Liste zu geben.',
    'settings.folderUseMain': 'Hauptliste in diesem Ordner verwenden',
    'settings.formsLabel': 'Wortformen',
    'settings.formsEn': 'EN',
    'settings.formsPt': 'PT',
    'settings.formsOff': 'Aus',
    'settings.formsEnName': 'Englisch',
    'settings.formsPtName': 'Portugiesisch',
    'settings.formsOffName': 'keine',
    'settings.formsHint': 'EN / PT / Aus: welche Wortform-Vermutungen ein Wörterbuch bekommt, wenn ein Wort nicht wörtlich gefunden wird (Plurale, Verbendungen, angehängte Pronomen, fehlende Akzente). In jedem Ordner gleich.',
    'settings.sources': 'Importquellen',
    'settings.keepSources': 'Quelldateien nach Import behalten',
    'settings.keepSourcesHint':
      'Wenn aus, werden sideloadete Dateien nach einem verifizierten Import gelöscht.',
    'settings.keepPrompt':
      'Eine Kopie Ihres benutzerdefinierten Wörterbuchs nach der Indexierung in MyStyle/SnDict/ behalten? Wählen Sie Löschen, um die Quelldatei nach dem Aufbau zu entfernen.',
    'settings.removeDict': 'Entfernen',
    'settings.deleteDictPrompt':
      'Dieses Wörterbuch entfernen? Seine Datenbank und etwaige übrige Quelldateien werden gelöscht; es erscheint beim Neuladen nicht wieder.',
    'settings.deleteSourcesLeft':
      'Wörterbuch entfernt, aber seine Quelldateien konnten nicht gelöscht werden — es erscheint beim nächsten Neuladen des Plugins möglicherweise wieder.',
    'settings.export': 'Wörterbücher exportieren',
    'settings.exportFolder': 'Diesen Ordner verwenden',
    'settings.newFolder': 'Neuer Ordner',
    'settings.exportNoSpace':
      'Nicht genug freier Speicher zum Exportieren — es wurde nichts kopiert.',
    'settings.exportPluginDir':
      'Wählen Sie zum Exportieren einen Ordner außerhalb des plugin-eigenen Speichers.',
    'settings.exportDone': 'Export abgeschlossen',
    'settings.restore': 'Von hier wiederherstellen',
    'settings.restorePrompt':
      'Aus dieser Sicherung wiederherstellen? Dies ersetzt Ihre aktuellen Wörterbücher und gespeicherten Wörter.',
    'settings.restoreDone': 'Wiederhergestellt',
    'settings.restoreReopen': 'Plugin neu öffnen, um abzuschließen',
    'settings.restoreNoBackup': 'Keine Wörterbuch-Sicherungen in diesem Ordner gefunden.',
    'settings.restoreSnapshotFailed': 'Sicherheitskopie fehlgeschlagen — nichts wurde geändert.',
    'common.keep': 'Behalten',
    'common.delete': 'Löschen',
    'common.cancel': 'Abbrechen',
    'notes.addNote': 'Notiz hinzufügen',
    'notes.editNote': 'Bearbeiten',
    'notes.addLine': 'Zeile hinzufügen',
    'notes.deletePrompt': 'Die Notiz „{word}“ mit Spitznamen und Zeilen löschen?',
    'notes.name': 'Name',
    'notes.nicknames': 'Spitznamen',
    'notes.nicknamesHint': 'Mit Kommas trennen',
    'notes.summary': 'Zusammenfassung',
    'notes.type': 'Art',
    'notes.typeNone': 'Keine',
    'notes.cat.character': 'Figur',
    'notes.cat.place': 'Ort',
    'notes.cat.magic': 'Magie',
    'notes.cat.group': 'Gruppe',
    'notes.cat.item': 'Gegenstand',
    'notes.cat.term': 'Begriff',
    'notes.cat.event': 'Ereignis',
    'notes.cat.theme': 'Thema',
    'notes.saveIn': 'Speichern in',
    'notes.general': 'Allgemein',
    'notes.generalHint': 'jedes Buch',
    'notes.whichSeries': 'Zu welcher Reihe gehört dieses Buch?',
    'notes.newSeries': 'Neue Reihe',
    'notes.noSeries': 'Keine Reihe',
    'notes.seriesName': 'Name der Reihe',
    'notes.also': 'Auch',
    'notes.created': 'Erstellt',
    'notes.edited': 'Zusammenfassung bearbeitet',
    'notes.renamedFrom': 'Umbenannt von {name}',
    'notes.page': 'S. {n}',
    'notes.laterLines': '{n} von späteren Seiten',
    'notes.show': 'Anzeigen',
    'notes.goToPage': 'Zu Seite {n}',
    'notes.line': 'Zeile',
    'notes.editLine': 'Zeile bearbeiten',
    'notes.lineHint': 'Leer lassen, um die Zeile zu entfernen.',
    'notes.emptyName': 'Gib einen Namen ein.',
    'notes.emptyLine': 'Gib einen Text ein.',
    'notes.exists': 'Hier gibt es schon eine Notiz mit diesem Namen.',
    'notes.tooLong': 'Zu lang – bitte kürzen.',
    'notes.unavailable': 'Notizen sind nicht verfügbar – gespeicherte Wörter sind schreibgeschützt.',
    'notes.notes': 'Notizen',
    'notes.spoilerShield': 'Zeilen von späteren Seiten ausblenden',
    'notes.spoilerShieldHint': 'Zeilen, die du weiter hinten in diesem Buch geschrieben hast, bleiben verborgen, bis du auf Anzeigen tippst.',
    'notes.types': 'Notiztypen',
    'notes.typesHint': 'Die Typen, die beim Schreiben einer Notiz zur Auswahl stehen. Umbenennen, umsortieren, ausblenden oder eigene hinzufügen. Ein ausgeblendeter Typ bleibt bei den Notizen, die ihn haben.',
    'notes.typeRename': 'Umbenennen',
    'notes.typeHide': 'Ausblenden',
    'notes.typesHidden': 'Ausgeblendet:',
    'notes.typeNew': 'Neuer Typ',
    'notes.typeAdd': 'Hinzufügen',
    'notes.typesReset': 'Standardtypen',
    'notes.findInBook': 'Im Buch suchen',
    'notes.searching': 'Suche … S. {page} von {total}',
    'notes.found': '{n} gefunden',
    'notes.stop': 'Stopp',
    'notes.firstMention': 'Erste Erwähnung: S. {n}',
    'notes.earlierPages': 'Frühere Seiten',
    'notes.thisPage': 'Diese Seite',
    'notes.laterPages': 'Spätere Seiten: {n}',
    'notes.noMentions': 'In diesem Buch nicht gefunden.',
    'notes.noText': 'Diese Datei enthält keinen durchsuchbaren Text.',
    'notes.morePages': '{n} weitere Seiten',
    'notes.more': '{n} weitere',
    'notes.noMatches': 'Keine passenden Notizen.',
    'notes.allSeries': 'Alle Reihen',
    'notes.glossary': 'Glossar',
    'notes.search': 'Suchen',
    'notes.sortAZ': 'A–Z',
    'notes.sortRecent': 'Neueste',
    'notes.sortFirstPage': 'Nach Seite',
    'notes.allTypes': 'Alle',
    'notes.empty': 'Noch keine Notizen.',
    'notes.series': 'Reihen',
    'notes.books': '{n} Bücher',
    'notes.noteCount': '{n} Notizen',
    'notes.rename': 'Umbenennen',
    'notes.deleteSeries': 'Reihe löschen',
    'notes.seriesNotEmpty': 'Verschiebe oder lösche zuerst die Notizen.',
    'notes.seriesExists': 'Es gibt schon eine Reihe mit diesem Namen.',
    'notes.changeSeries': 'Reihe ändern',
    'notes.thisBook': 'Dieses Buch',
    'notes.export': 'Glossar exportieren',
    'notes.exported': 'Gespeichert unter {path}',
    'notes.exportFailed': 'Export fehlgeschlagen.',
    'notes.suggest': 'Namen, die du notieren könntest',
    'notes.scan': 'Dieses Buch durchsuchen',
    'notes.timesSeen': '×{n}',
    'notes.noSuggestions': 'Keine neuen Namen gefunden.',
    'history.title': 'Suchverlauf',
    'history.kindle': 'Kindle-Kopie erstellen',
    'history.kindleHint': 'Schreibt EXPORT/SnDict/Kindle/vocab.db im Format des Kindle-Vokabeltrainers, für Karteikarten-Tools, die für den Kindle gemacht sind.',
    'history.kindleDone': '{n} Suchen in EXPORT/SnDict/Kindle/vocab.db gespeichert',
    'history.kindleEmpty': 'Noch keine Suchen gespeichert.',
    'history.kindleFailed': 'Die Kopie konnte nicht erstellt werden.',
    'notes.suggestHint': 'Großgeschriebene Namen aus den Seiten bis zu dieser, die noch keine Notiz sind.',
    'notes.noPage': 'Die aktuelle Seite ließ sich nicht ermitteln. Bitte erneut scannen.',
    'notes.exporting': 'Wird exportiert…',
    'notes.exportPartial': 'Nur {path} wurde gespeichert; der Rest ist fehlgeschlagen.',
    'files.noAccess': 'SnDict darf keine Dateien speichern. Erlaube den Dateizugriff und versuche es erneut.',
  },
};

// Toolbar button label — the firmware reads this as a JSON-encoded
// {locale: string} map and picks the right one for the device
// locale (see Sticker plugin's logcat trace for the proven shape).
const BUTTON_NAME: Record<string, string> = {
  en: 'Lookup',
  zh_CN: '查询',
  zh_TW: '查詢',
  ja: '検索',
  th: 'ค้นหา',
  nl: 'Opzoeken',
  de: 'Nachschlagen',
};

// Plugin display name on the plugin manager card.
const PLUGIN_NAME: Record<string, string> = {
  en: 'Dictionary',
  zh_CN: '词典',
  zh_TW: '詞典',
  ja: '辞書',
  th: 'พจนานุกรม',
  nl: 'Woordenboek',
  de: 'Wörterbuch',
};

const FALLBACK_LOCALE = 'en';

const normaliseLocale = (raw: string): string => {
  // Map BCP-47 hyphens to firmware-style underscores so 'zh-CN' from
  // Intl resolves the same row as our 'zh_CN' table key.
  const swap = raw.replace('-', '_');
  if (STRINGS[swap]) {
    return swap;
  }
  // Try language-only (e.g. 'zh_HK' -> 'zh' -> not present, then en).
  const lang = swap.split('_')[0];
  if (STRINGS[lang]) {
    return lang;
  }
  // Cantonese / Hong Kong falls back to traditional rather than en.
  if (swap.startsWith('zh') && STRINGS.zh_TW) {
    return 'zh_TW';
  }
  return FALLBACK_LOCALE;
};

export const detectLocale = (): string => {
  try {
    if (typeof Intl !== 'undefined' && Intl.Collator) {
      const resolved = new Intl.Collator().resolvedOptions().locale;
      if (resolved) {
        return normaliseLocale(resolved);
      }
    }
  } catch {
    // fall through
  }
  return FALLBACK_LOCALE;
};

const LOCALE = detectLocale();

export const t = (id: StringId, locale: string = LOCALE): string => {
  const resolved = normaliseLocale(locale);
  return (
    STRINGS[resolved]?.[id] ?? STRINGS[FALLBACK_LOCALE][id] ?? String(id)
  );
};

// t() with {name} placeholders filled in. A placeholder with no value
// stays as written.
export const tf = (
  id: StringId,
  vars: Record<string, string | number>,
  locale: string = LOCALE,
): string =>
  t(id, locale).replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in vars ? String(vars[key]) : whole,
  );

// JSON-encoded map of {locale: name} — what the firmware expects in
// PluginButton.name and PluginConfig.json's `name` field. Identical
// shape across both, so one helper covers both consumers.
export const localizedButtonName = (): string => JSON.stringify(BUTTON_NAME);
export const localizedPluginName = (): string => JSON.stringify(PLUGIN_NAME);
// The sidebar Glossary button (ADR-0013), from each locale's
// notes.glossary string.
export const localizedGlossaryButtonName = (): string =>
  JSON.stringify(
    Object.fromEntries(Object.keys(BUTTON_NAME).map(locale => [locale, t('notes.glossary', locale)])),
  );

export const __testing__ = {
  STRINGS,
  BUTTON_NAME,
  PLUGIN_NAME,
  normaliseLocale,
};
