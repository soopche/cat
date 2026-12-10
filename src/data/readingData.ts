import {
  WORD_DATABASE,
  WORDS_BY_LETTER,
  WORD_EMOJIS,
  RIDDLES_DATA,
  formatSyllables,
} from './words';

export type ReadingLanguage = 'ru' | 'en';
export type ReadingDifficulty = 'easy' | 'medium' | 'hard';

export interface ReadingWordItem {
  id: string;
  word: string;
  syllables: string;
  emoji: string;
  hint?: string;
}

export interface ReadingStoryItem {
  id: string;
  title: string;
  difficulty: 'easy' | 'medium';
  emoji: string;
  text: string;
  hint?: string;
}

const BASE_RU_WORDS: Record<ReadingDifficulty, ReadingWordItem[]> = {
  easy: [
    { id: 'ru_e_1', word: 'КОТ', syllables: 'КОТ', emoji: '🐱' },
    { id: 'ru_e_2', word: 'ДОМ', syllables: 'ДОМ', emoji: '🏠' },
    { id: 'ru_e_3', word: 'МАМА', syllables: 'МА-МА', emoji: '👩' },
    { id: 'ru_e_4', word: 'ПАПА', syllables: 'ПА-ПА', emoji: '👨' },
    { id: 'ru_e_5', word: 'МЯЧ', syllables: 'МЯЧ', emoji: '⚽' },
    { id: 'ru_e_6', word: 'СЫР', syllables: 'СЫР', emoji: '🧀' },
    { id: 'ru_e_7', word: 'РЫБА', syllables: 'РЫ-БА', emoji: '🐟' },
    { id: 'ru_e_8', word: 'ЛУНА', syllables: 'ЛУ-НА', emoji: '🌙' },
    { id: 'ru_e_9', word: 'ВОДА', syllables: 'ВО-ДА', emoji: '💧' },
    { id: 'ru_e_10', word: 'ЛИСА', syllables: 'ЛИ-СА', emoji: '🦊' },
    { id: 'ru_e_11', word: 'СОВА', syllables: 'СО-ВА', emoji: '🦉' },
    { id: 'ru_e_12', word: 'ЗАЯЦ', syllables: 'ЗА-ЯЦ', emoji: '🐰' },
    { id: 'ru_e_13', word: 'ВОЛК', syllables: 'ВОЛК', emoji: '🐺' },
    { id: 'ru_e_14', word: 'СЛОН', syllables: 'СЛОН', emoji: '🐘' },
    { id: 'ru_e_15', word: 'УТКА', syllables: 'УТ-КА', emoji: '🦆' },
    { id: 'ru_e_16', word: 'КАША', syllables: 'КА-ША', emoji: '🥣' },
    { id: 'ru_e_17', word: 'РОЗА', syllables: 'РО-ЗА', emoji: '🌹' },
    { id: 'ru_e_18', word: 'НЕБО', syllables: 'НЕ-БО', emoji: '☁️' },
    { id: 'ru_e_19', word: 'МОРЕ', syllables: 'МО-РЕ', emoji: '🌊' },
    { id: 'ru_e_20', word: 'ЛЕТО', syllables: 'ЛЕ-ТО', emoji: '☀️' },
    { id: 'ru_e_21', word: 'ЗИМА', syllables: 'ЗИ-МА', emoji: '❄️' },
    { id: 'ru_e_22', word: 'РУКА', syllables: 'РУ-КА', emoji: '✋' },
    { id: 'ru_e_23', word: 'НОГА', syllables: 'НО-ГА', emoji: '🦶' },
    { id: 'ru_e_24', word: 'ХЛЕБ', syllables: 'ХЛЕБ', emoji: '🍞' },
    { id: 'ru_e_25', word: 'ТИГР', syllables: 'ТИГР', emoji: '🐯' },
  ],
  medium: [
    { id: 'ru_m_1', word: 'КОРОВА', syllables: 'КО-РО-ВА', emoji: '🐄' },
    { id: 'ru_m_2', word: 'СОБАКА', syllables: 'СО-БА-КА', emoji: '🐶' },
    { id: 'ru_m_3', word: 'МОЛОКО', syllables: 'МО-ЛО-КО', emoji: '🥛' },
    { id: 'ru_m_4', word: 'ЯБЛОКО', syllables: 'ЯБ-ЛО-КО', emoji: '🍎' },
    { id: 'ru_m_5', word: 'РАДУГА', syllables: 'РА-ДУ-ГА', emoji: '🌈' },
    { id: 'ru_m_6', word: 'СОЛНЦЕ', syllables: 'СОЛН-ЦЕ', emoji: '🌞' },
    { id: 'ru_m_7', word: 'МАШИНА', syllables: 'МА-ШИ-НА', emoji: '🚗' },
    { id: 'ru_m_8', word: 'РАКЕТА', syllables: 'РА-КЕ-ТА', emoji: '🚀' },
    { id: 'ru_m_9', word: 'ЗВЕЗДА', syllables: 'ЗВЕЗ-ДА', emoji: '⭐' },
    { id: 'ru_m_10', word: 'ДЕРЕВО', syllables: 'ДЕ-РЕ-ВО', emoji: '🌳' },
    { id: 'ru_m_11', word: 'ЦВЕТОК', syllables: 'ЦВЕ-ТОК', emoji: '🌸' },
    { id: 'ru_m_12', word: 'БАБОЧКА', syllables: 'БА-БОЧ-КА', emoji: '🦋' },
    { id: 'ru_m_13', word: 'КОТЁНОК', syllables: 'КО-ТЁ-НОК', emoji: '🐈' },
    { id: 'ru_m_14', word: 'МЕДВЕДЬ', syllables: 'МЕД-ВЕДЬ', emoji: '🐻' },
    { id: 'ru_m_15', word: 'ЛЯГУШКА', syllables: 'ЛЯ-ГУШ-КА', emoji: '🐸' },
    { id: 'ru_m_16', word: 'ПОДУШКА', syllables: 'ПО-ДУШ-КА', emoji: '🛏️' },
    { id: 'ru_m_17', word: 'ИГРУШКА', syllables: 'ИГ-РУШ-КА', emoji: '🧸' },
    { id: 'ru_m_18', word: 'КРАСКИ', syllables: 'КРАС-КИ', emoji: '🎨' },
    { id: 'ru_m_19', word: 'УЛЫБКА', syllables: 'У-ЛЫБ-КА', emoji: '😊' },
    { id: 'ru_m_20', word: 'ДРУЖБА', syllables: 'ДРУЖ-БА', emoji: '🤝' },
    { id: 'ru_m_21', word: 'САМОЛЁТ', syllables: 'СА-МО-ЛЁТ', emoji: '✈️' },
    { id: 'ru_m_22', word: 'КОРАБЛЬ', syllables: 'КО-РАБЛЬ', emoji: '🚢' },
    { id: 'ru_m_23', word: 'ПИНГВИН', syllables: 'ПИНГ-ВИН', emoji: '🐧' },
    { id: 'ru_m_24', word: 'ДЕЛЬФИН', syllables: 'ДЕЛЬ-ФИН', emoji: '🐬' },
    { id: 'ru_m_25', word: 'МОРКОВЬ', syllables: 'МОР-КОВЬ', emoji: '🥕' },
  ],
  hard: [
    { id: 'ru_h_1', word: 'КОСМОНАВТ', syllables: 'КОС-МО-НАВТ', emoji: '👨‍🚀' },
    { id: 'ru_h_2', word: 'ВЕЛОСИПЕД', syllables: 'ВЕ-ЛО-СИ-ПЕД', emoji: '🚲' },
    { id: 'ru_h_3', word: 'МОРОЖЕНОЕ', syllables: 'МО-РО-ЖЕ-НО-Е', emoji: '🍦' },
    { id: 'ru_h_4', word: 'КЛУБНИКА', syllables: 'КЛУБ-НИ-КА', emoji: '🍓' },
    { id: 'ru_h_5', word: 'ЧЕРЕПАХА', syllables: 'ЧЕ-РЕ-ПА-ХА', emoji: '🐢' },
    { id: 'ru_h_6', word: 'КРОКОДИЛ', syllables: 'КРО-КО-ДИЛ', emoji: '🐊' },
    { id: 'ru_h_7', word: 'ДИНОЗАВР', syllables: 'ДИ-НО-ЗАВР', emoji: '🦖' },
    { id: 'ru_h_8', word: 'БИБЛИОТЕКА', syllables: 'БИБ-ЛИ-О-ТЕ-КА', emoji: '📚' },
    { id: 'ru_h_9', word: 'ПУТЕШЕСТВИЕ', syllables: 'ПУ-ТЕ-ШЕСТ-ВИ-Е', emoji: '🧭' },
    { id: 'ru_h_10', word: 'КОМПЬЮТЕР', syllables: 'КОМ-ПЬЮ-ТЕР', emoji: '💻' },
    { id: 'ru_h_11', word: 'КЛАВИАТУРА', syllables: 'КЛА-ВИ-А-ТУ-РА', emoji: '⌨️' },
    { id: 'ru_h_12', word: 'ШОКОЛАДКА', syllables: 'ШО-КО-ЛАД-КА', emoji: '🍫' },
    { id: 'ru_h_13', word: 'АПЕЛЬСИН', syllables: 'А-ПЕЛЬ-СИН', emoji: '🍊' },
    { id: 'ru_h_14', word: 'ВЕРТОЛЁТ', syllables: 'ВЕР-ТО-ЛЁТ', emoji: '🚁' },
    { id: 'ru_h_15', word: 'СНЕГОВИК', syllables: 'СНЕ-ГО-ВИК', emoji: '⛄' },
    { id: 'ru_h_16', word: 'ПОДСОЛНУХ', syllables: 'ПОД-СОЛ-НУХ', emoji: '🌻' },
    { id: 'ru_h_17', word: 'ЗЕМЛЯНИКА', syllables: 'ЗЕМ-ЛЯ-НИ-КА', emoji: '🫐' },
    { id: 'ru_h_18', word: 'ТЕЛЕВИЗОР', syllables: 'ТЕ-ЛЕ-ВИ-ЗОР', emoji: '📺' },
    { id: 'ru_h_19', word: 'ХОЛОДИЛЬНИК', syllables: 'ХО-ЛО-ДИЛЬ-НИК', emoji: '🧊' },
    { id: 'ru_h_20', word: 'КАРАНДАШИ', syllables: 'КА-РАН-ДА-ШИ', emoji: '✏️' },
    { id: 'ru_h_21', word: 'ПРИКЛЮЧЕНИЕ', syllables: 'ПРИ-КЛЮ-ЧЕ-НИ-Е', emoji: '🗺️' },
    { id: 'ru_h_22', word: 'ДЕНЬ РОЖДЕНИЯ', syllables: 'ДЕНЬ РОЖ-ДЕ-НИ-Я', emoji: '🎂' },
    { id: 'ru_h_23', word: 'АСТРОНОМИЯ', syllables: 'АС-ТРО-НО-МИ-Я', emoji: '🔭' },
    { id: 'ru_h_24', word: 'ПАРОВОЗИК', syllables: 'ПА-РО-ВО-ЗИК', emoji: '🚂' },
  ],
};

const CATEGORY_FALLBACK_EMOJIS: Record<string, string> = {
  HUNGER: '🍽️',
  LOVE: '❤️',
  SLEEP: '🌙',
  CLEAN: '🫧',
  HAPPINESS: '🎈',
  COMMANDS: '🐾',
  ANIMALS: '🦊',
  PROFESSIONS: '🎓',
  EMOTIONS: '😊',
  NATURE: '🌿',
  HOUSE: '🏠',
  BODY: '✋',
  COMMUNICATION: '💬',
};

function buildMergedRussianReadingWords(): Record<ReadingDifficulty, ReadingWordItem[]> {
  const easy: ReadingWordItem[] = [...BASE_RU_WORDS.easy];
  const medium: ReadingWordItem[] = [...BASE_RU_WORDS.medium];
  const hard: ReadingWordItem[] = [...BASE_RU_WORDS.hard];

  const seenNormalized = new Set<string>();
  const normKey = (w: string) => w.trim().toUpperCase().replace(/Ё/g, 'Е');

  for (const list of [easy, medium, hard]) {
    for (const item of list) {
      seenNormalized.add(normKey(item.word));
    }
  }

  const riddleEmojiMap = new Map<string, string>();
  for (const r of RIDDLES_DATA) {
    if (r.answer && r.emoji) {
      riddleEmojiMap.set(normKey(r.answer), r.emoji);
    }
  }

  let extraEasyIdx = easy.length + 1;
  let extraMediumIdx = medium.length + 1;
  let extraHardIdx = hard.length + 1;

  const addRussianWord = (rawWord: string, categoryKey?: string) => {
    const cleanWord = rawWord.trim().toUpperCase();
    if (!cleanWord) return;
    const key = normKey(cleanWord);
    if (seenNormalized.has(key)) return;
    seenNormalized.add(key);

    const emoji =
      WORD_EMOJIS[cleanWord] ||
      riddleEmojiMap.get(key) ||
      (categoryKey && CATEGORY_FALLBACK_EMOJIS[categoryKey]) ||
      '📖';
    const syllables = formatSyllables(cleanWord) || cleanWord;
    const isPhrase = cleanWord.includes(' ');
    const letterCount = cleanWord.replace(/\s+/g, '').length;

    if (!isPhrase && letterCount <= 5) {
      easy.push({
        id: `ru_e_${extraEasyIdx++}`,
        word: cleanWord,
        syllables,
        emoji,
      });
    } else if (!isPhrase && letterCount <= 7) {
      medium.push({
        id: `ru_m_${extraMediumIdx++}`,
        word: cleanWord,
        syllables,
        emoji,
      });
    } else {
      hard.push({
        id: `ru_h_${extraHardIdx++}`,
        word: cleanWord,
        syllables,
        emoji,
      });
    }
  };

  for (const [categoryKey, words] of Object.entries(WORD_DATABASE)) {
    for (const w of words) {
      addRussianWord(w, categoryKey);
    }
  }

  for (const words of Object.values(WORDS_BY_LETTER)) {
    for (const w of words) {
      addRussianWord(w);
    }
  }

  for (const r of RIDDLES_DATA) {
    addRussianWord(r.answer);
  }

  return { easy, medium, hard };
}

export const READING_WORDS: Record<ReadingLanguage, Record<ReadingDifficulty, ReadingWordItem[]>> = {
  ru: buildMergedRussianReadingWords(),
  en: {
    easy: [
      { id: 'en_e_1', word: 'CAT', syllables: 'CAT', emoji: '🐱', hint: 'Кот' },
      { id: 'en_e_2', word: 'DOG', syllables: 'DOG', emoji: '🐶', hint: 'Собака' },
      { id: 'en_e_3', word: 'SUN', syllables: 'SUN', emoji: '☀️', hint: 'Солнце' },
      { id: 'en_e_4', word: 'MOON', syllables: 'MOON', emoji: '🌙', hint: 'Луна' },
      { id: 'en_e_5', word: 'STAR', syllables: 'STAR', emoji: '⭐', hint: 'Звезда' },
      { id: 'en_e_6', word: 'MILK', syllables: 'MILK', emoji: '🥛', hint: 'Молоко' },
      { id: 'en_e_7', word: 'FISH', syllables: 'FISH', emoji: '🐟', hint: 'Рыба' },
      { id: 'en_e_8', word: 'BIRD', syllables: 'BIRD', emoji: '🐦', hint: 'Птица' },
      { id: 'en_e_9', word: 'BEAR', syllables: 'BEAR', emoji: '🐻', hint: 'Медведь' },
      { id: 'en_e_10', word: 'FROG', syllables: 'FROG', emoji: '🐸', hint: 'Лягушка' },
      { id: 'en_e_11', word: 'DUCK', syllables: 'DUCK', emoji: '🦆', hint: 'Утка' },
      { id: 'en_e_12', word: 'LION', syllables: 'LI-ON', emoji: '🦁', hint: 'Лев' },
      { id: 'en_e_13', word: 'TREE', syllables: 'TREE', emoji: '🌳', hint: 'Дерево' },
      { id: 'en_e_14', word: 'BOOK', syllables: 'BOOK', emoji: '📖', hint: 'Книга' },
      { id: 'en_e_15', word: 'BALL', syllables: 'BALL', emoji: '⚽', hint: 'Мяч' },
      { id: 'en_e_16', word: 'CAKE', syllables: 'CAKE', emoji: '🎂', hint: 'Торт' },
      { id: 'en_e_17', word: 'HOME', syllables: 'HOME', emoji: '🏠', hint: 'Дом' },
      { id: 'en_e_18', word: 'RAIN', syllables: 'RAIN', emoji: '🌧️', hint: 'Дождь' },
      { id: 'en_e_19', word: 'SNOW', syllables: 'SNOW', emoji: '❄️', hint: 'Снег' },
      { id: 'en_e_20', word: 'SHIP', syllables: 'SHIP', emoji: '🚢', hint: 'Корабль' },
      { id: 'en_e_21', word: 'CAR', syllables: 'CAR', emoji: '🚗', hint: 'Машина' },
      { id: 'en_e_22', word: 'BLUE', syllables: 'BLUE', emoji: '🔵', hint: 'Синий' },
      { id: 'en_e_23', word: 'RED', syllables: 'RED', emoji: '🔴', hint: 'Красный' },
      { id: 'en_e_24', word: 'HAND', syllables: 'HAND', emoji: '✋', hint: 'Рука' },
      // Слова из базы печатанья (Еда, Дом, Природа, Животные, Тело, Эмоции, Общение)
      { id: 'en_e_25', word: 'SOUP', syllables: 'SOUP', emoji: '🥣', hint: 'Суп' },
      { id: 'en_e_26', word: 'TEA', syllables: 'TEA', emoji: '☕', hint: 'Чай' },
      { id: 'en_e_27', word: 'JUICE', syllables: 'JUICE', emoji: '🧃', hint: 'Сок' },
      { id: 'en_e_28', word: 'RICE', syllables: 'RICE', emoji: '🍚', hint: 'Рис' },
      { id: 'en_e_29', word: 'BREAD', syllables: 'BREAD', emoji: '🍞', hint: 'Хлеб' },
      { id: 'en_e_30', word: 'MEAT', syllables: 'MEAT', emoji: '🥩', hint: 'Мясо' },
      { id: 'en_e_31', word: 'PEAR', syllables: 'PEAR', emoji: '🍐', hint: 'Груша' },
      { id: 'en_e_32', word: 'PLUM', syllables: 'PLUM', emoji: '🍑', hint: 'Слива' },
      { id: 'en_e_33', word: 'MELON', syllables: 'MEL-ON', emoji: '🍈', hint: 'Дыня' },
      { id: 'en_e_34', word: 'PIZZA', syllables: 'PIZ-ZA', emoji: '🍕', hint: 'Пицца' },
      { id: 'en_e_35', word: 'HONEY', syllables: 'HON-EY', emoji: '🍯', hint: 'Мёд' },
      { id: 'en_e_36', word: 'LOVE', syllables: 'LOVE', emoji: '❤️', hint: 'Любовь' },
      { id: 'en_e_37', word: 'KIND', syllables: 'KIND', emoji: '✨', hint: 'Добрый' },
      { id: 'en_e_38', word: 'HEART', syllables: 'HEART', emoji: '💖', hint: 'Сердце' },
      { id: 'en_e_39', word: 'SMILE', syllables: 'SMILE', emoji: '😊', hint: 'Улыбка' },
      { id: 'en_e_40', word: 'SLEEP', syllables: 'SLEEP', emoji: '💤', hint: 'Спать / Сон' },
      { id: 'en_e_41', word: 'NIGHT', syllables: 'NIGHT', emoji: '🌑', hint: 'Ночь' },
      { id: 'en_e_42', word: 'BED', syllables: 'BED', emoji: '🛏️', hint: 'Кровать' },
      { id: 'en_e_43', word: 'DREAM', syllables: 'DREAM', emoji: '💭', hint: 'Мечта / Сон' },
      { id: 'en_e_44', word: 'SOAP', syllables: 'SOAP', emoji: '🧼', hint: 'Мыло' },
      { id: 'en_e_45', word: 'BATH', syllables: 'BATH', emoji: '🛁', hint: 'Ванна' },
      { id: 'en_e_46', word: 'CLEAN', syllables: 'CLEAN', emoji: '🫧', hint: 'Чистый' },
      { id: 'en_e_47', word: 'WASH', syllables: 'WASH', emoji: '🚿', hint: 'Мыть' },
      { id: 'en_e_48', word: 'GAME', syllables: 'GAME', emoji: '🎲', hint: 'Игра' },
      { id: 'en_e_49', word: 'TOY', syllables: 'TOY', emoji: '🧸', hint: 'Игрушка' },
      { id: 'en_e_50', word: 'SONG', syllables: 'SONG', emoji: '🎵', hint: 'Песня' },
      { id: 'en_e_51', word: 'DANCE', syllables: 'DANCE', emoji: '💃', hint: 'Танец' },
      { id: 'en_e_52', word: 'JUMP', syllables: 'JUMP', emoji: '🦘', hint: 'Прыжок' },
      { id: 'en_e_53', word: 'RUN', syllables: 'RUN', emoji: '🏃', hint: 'Бежать' },
      { id: 'en_e_54', word: 'WOLF', syllables: 'WOLF', emoji: '🐺', hint: 'Волк' },
      { id: 'en_e_55', word: 'FOX', syllables: 'FOX', emoji: '🦊', hint: 'Лиса' },
      { id: 'en_e_56', word: 'OWL', syllables: 'OWL', emoji: '🦉', hint: 'Сова' },
      { id: 'en_e_57', word: 'GOAT', syllables: 'GOAT', emoji: '🐐', hint: 'Коза' },
      { id: 'en_e_58', word: 'MOUSE', syllables: 'MOUSE', emoji: '🐭', hint: 'Мышка' },
      { id: 'en_e_59', word: 'WHALE', syllables: 'WHALE', emoji: '🐳', hint: 'Кит' },
      { id: 'en_e_60', word: 'HORSE', syllables: 'HORSE', emoji: '🐴', hint: 'Лошадь' },
      { id: 'en_e_61', word: 'SHEEP', syllables: 'SHEEP', emoji: '🐑', hint: 'Овечка' },
      { id: 'en_e_62', word: 'COW', syllables: 'COW', emoji: '🐄', hint: 'Корова' },
      { id: 'en_e_63', word: 'BEE', syllables: 'BEE', emoji: '🐝', hint: 'Пчела' },
      { id: 'en_e_64', word: 'COOK', syllables: 'COOK', emoji: '👨‍🍳', hint: 'Повар' },
      { id: 'en_e_65', word: 'PILOT', syllables: 'PI-LOT', emoji: '👨‍✈️', hint: 'Пилот' },
      { id: 'en_e_66', word: 'CLOWN', syllables: 'CLOWN', emoji: '🤡', hint: 'Клоун' },
      { id: 'en_e_67', word: 'SKY', syllables: 'SKY', emoji: '☁️', hint: 'Небо' },
      { id: 'en_e_68', word: 'SEA', syllables: 'SEA', emoji: '🌊', hint: 'Море' },
      { id: 'en_e_69', word: 'RIVER', syllables: 'RIV-ER', emoji: '🏞️', hint: 'Река' },
      { id: 'en_e_70', word: 'LAKE', syllables: 'LAKE', emoji: '💧', hint: 'Озеро' },
      { id: 'en_e_71', word: 'WIND', syllables: 'WIND', emoji: '🌬️', hint: 'Ветер' },
      { id: 'en_e_72', word: 'GRASS', syllables: 'GRASS', emoji: '🌿', hint: 'Трава' },
      { id: 'en_e_73', word: 'CLOUD', syllables: 'CLOUD', emoji: '☁️', hint: 'Облако' },
      { id: 'en_e_74', word: 'TABLE', syllables: 'TA-BLE', emoji: '🪑', hint: 'Стол' },
      { id: 'en_e_75', word: 'CHAIR', syllables: 'CHAIR', emoji: '🪑', hint: 'Стул' },
      { id: 'en_e_76', word: 'DOOR', syllables: 'DOOR', emoji: '🚪', hint: 'Дверь' },
      { id: 'en_e_77', word: 'LAMP', syllables: 'LAMP', emoji: '💡', hint: 'Лампа' },
      { id: 'en_e_78', word: 'CLOCK', syllables: 'CLOCK', emoji: '⏰', hint: 'Часы' },
      { id: 'en_e_79', word: 'SPOON', syllables: 'SPOON', emoji: '🥄', hint: 'Ложка' },
      { id: 'en_e_80', word: 'CUP', syllables: 'CUP', emoji: '☕', hint: 'Чашка' },
      { id: 'en_e_81', word: 'NOSE', syllables: 'NOSE', emoji: '👃', hint: 'Нос' },
      { id: 'en_e_82', word: 'EYES', syllables: 'EYES', emoji: '👀', hint: 'Глаза' },
      { id: 'en_e_83', word: 'EARS', syllables: 'EARS', emoji: '👂', hint: 'Уши' },
      { id: 'en_e_84', word: 'TOOTH', syllables: 'TOOTH', emoji: '🦷', hint: 'Зуб' },
      { id: 'en_e_85', word: 'PAW', syllables: 'PAW', emoji: '🐾', hint: 'Лапка' },
      { id: 'en_e_86', word: 'TAIL', syllables: 'TAIL', emoji: '🐈', hint: 'Хвост' },
      { id: 'en_e_87', word: 'HELLO', syllables: 'HEL-LO', emoji: '👋', hint: 'Привет' },
      { id: 'en_e_88', word: 'BYE', syllables: 'BYE', emoji: '🙋', hint: 'Пока' },
      { id: 'en_e_89', word: 'YES', syllables: 'YES', emoji: '👍', hint: 'Да' },
      { id: 'en_e_90', word: 'HAPPY', syllables: 'HAP-PY', emoji: '🥳', hint: 'Счастливый / Радостный' },
    ],
    medium: [
      { id: 'en_m_1', word: 'APPLE', syllables: 'AP-PLE', emoji: '🍎', hint: 'Яблоко' },
      { id: 'en_m_2', word: 'BANANA', syllables: 'BA-NA-NA', emoji: '🍌', hint: 'Банан' },
      { id: 'en_m_3', word: 'ORANGE', syllables: 'OR-ANGE', emoji: '🍊', hint: 'Апельсин' },
      { id: 'en_m_4', word: 'KITTEN', syllables: 'KIT-TEN', emoji: '🐈', hint: 'Котёнок' },
      { id: 'en_m_5', word: 'PUPPY', syllables: 'PUP-PY', emoji: '🐕', hint: 'Щенок' },
      { id: 'en_m_6', word: 'RABBIT', syllables: 'RAB-BIT', emoji: '🐰', hint: 'Кролик' },
      { id: 'en_m_7', word: 'TIGER', syllables: 'TI-GER', emoji: '🐯', hint: 'Тигр' },
      { id: 'en_m_8', word: 'MONKEY', syllables: 'MON-KEY', emoji: '🐒', hint: 'Обезьяна' },
      { id: 'en_m_9', word: 'PANDA', syllables: 'PAN-DA', emoji: '🐼', hint: 'Панда' },
      { id: 'en_m_10', word: 'FLOWER', syllables: 'FLOW-ER', emoji: '🌸', hint: 'Цветок' },
      { id: 'en_m_11', word: 'GARDEN', syllables: 'GAR-DEN', emoji: '🏡', hint: 'Сад' },
      { id: 'en_m_12', word: 'ROCKET', syllables: 'ROCK-ET', emoji: '🚀', hint: 'Ракета' },
      { id: 'en_m_13', word: 'PLANET', syllables: 'PLAN-ET', emoji: '🪐', hint: 'Планета' },
      { id: 'en_m_14', word: 'FRIEND', syllables: 'FRIEND', emoji: '🤝', hint: 'Друг' },
      { id: 'en_m_15', word: 'FAMILY', syllables: 'FAM-I-LY', emoji: '👨‍👩‍👧', hint: 'Семья' },
      { id: 'en_m_16', word: 'SCHOOL', syllables: 'SCHOOL', emoji: '🏫', hint: 'Школа' },
      { id: 'en_m_17', word: 'PENCIL', syllables: 'PEN-CIL', emoji: '✏️', hint: 'Карандаш' },
      { id: 'en_m_18', word: 'WINDOW', syllables: 'WIN-DOW', emoji: '🪟', hint: 'Окно' },
      { id: 'en_m_19', word: 'YELLOW', syllables: 'YEL-LOW', emoji: '💛', hint: 'Жёлтый' },
      { id: 'en_m_20', word: 'GREEN', syllables: 'GREEN', emoji: '💚', hint: 'Зелёный' },
      { id: 'en_m_21', word: 'SUMMER', syllables: 'SUM-MER', emoji: '🏖️', hint: 'Лето' },
      { id: 'en_m_22', word: 'WINTER', syllables: 'WIN-TER', emoji: '⛄', hint: 'Зима' },
      { id: 'en_m_23', word: 'CHEESE', syllables: 'CHEESE', emoji: '🧀', hint: 'Сыр' },
      { id: 'en_m_24', word: 'WATER', syllables: 'WA-TER', emoji: '💧', hint: 'Вода' },
      // Слова средней длины из базы печатанья
      { id: 'en_m_25', word: 'CARROT', syllables: 'CAR-ROT', emoji: '🥕', hint: 'Морковь' },
      { id: 'en_m_26', word: 'POTATO', syllables: 'PO-TA-TO', emoji: '🥔', hint: 'Картошка' },
      { id: 'en_m_27', word: 'TOMATO', syllables: 'TO-MA-TO', emoji: '🍅', hint: 'Помидор' },
      { id: 'en_m_28', word: 'COOKIE', syllables: 'COOK-IE', emoji: '🍪', hint: 'Печенье' },
      { id: 'en_m_29', word: 'CHERRY', syllables: 'CHER-RY', emoji: '🍒', hint: 'Вишня' },
      { id: 'en_m_30', word: 'DINNER', syllables: 'DIN-NER', emoji: '🍲', hint: 'Ужин / Обед' },
      { id: 'en_m_31', word: 'MOTHER', syllables: 'MOTH-ER', emoji: '👩', hint: 'Мама' },
      { id: 'en_m_32', word: 'FATHER', syllables: 'FA-THER', emoji: '👨', hint: 'Папа' },
      { id: 'en_m_33', word: 'SISTER', syllables: 'SIS-TER', emoji: '👧', hint: 'Сестра' },
      { id: 'en_m_34', word: 'PILLOW', syllables: 'PIL-LOW', emoji: '🛏️', hint: 'Подушка' },
      { id: 'en_m_35', word: 'BLANKET', syllables: 'BLAN-KET', emoji: '🧣', hint: 'Одеяло' },
      { id: 'en_m_36', word: 'SHOWER', syllables: 'SHOW-ER', emoji: '🚿', hint: 'Душ' },
      { id: 'en_m_37', word: 'TOWEL', syllables: 'TOW-EL', emoji: '🧖', hint: 'Полотенце' },
      { id: 'en_m_38', word: 'SHAMPOO', syllables: 'SHAM-POO', emoji: '🧴', hint: 'Шампунь' },
      { id: 'en_m_39', word: 'TURTLE', syllables: 'TUR-TLE', emoji: '🐢', hint: 'Черепаха' },
      { id: 'en_m_40', word: 'PARROT', syllables: 'PAR-ROT', emoji: '🦜', hint: 'Попугай' },
      { id: 'en_m_41', word: 'GIRAFFE', syllables: 'GI-RAFFE', emoji: '🦒', hint: 'Жираф' },
      { id: 'en_m_42', word: 'HAMSTER', syllables: 'HAM-STER', emoji: '🐹', hint: 'Хомячок' },
      { id: 'en_m_43', word: 'DOCTOR', syllables: 'DOC-TOR', emoji: '👨‍⚕️', hint: 'Врач / Доктор' },
      { id: 'en_m_44', word: 'TEACHER', syllables: 'TEACH-ER', emoji: '👩‍🏫', hint: 'Учитель' },
      { id: 'en_m_45', word: 'ARTIST', syllables: 'ART-IST', emoji: '🎨', hint: 'Художник' },
      { id: 'en_m_46', word: 'DRIVER', syllables: 'DRIV-ER', emoji: '🚌', hint: 'Водитель' },
      { id: 'en_m_47', word: 'FARMER', syllables: 'FARM-ER', emoji: '🧑‍🌾', hint: 'Фермер' },
      { id: 'en_m_48', word: 'BUILDER', syllables: 'BUILD-ER', emoji: '👷', hint: 'Строитель' },
      { id: 'en_m_49', word: 'FOREST', syllables: 'FOR-EST', emoji: '🌲', hint: 'Лес' },
      { id: 'en_m_50', word: 'AUTUMN', syllables: 'AU-TUMN', emoji: '🍂', hint: 'Осень' },
      { id: 'en_m_51', word: 'SPRING', syllables: 'SPRING', emoji: '🌱', hint: 'Весна' },
      { id: 'en_m_52', word: 'MIRROR', syllables: 'MIR-ROR', emoji: '🪞', hint: 'Зеркало' },
      { id: 'en_m_53', word: 'CARPET', syllables: 'CAR-PET', emoji: '🧶', hint: 'Ковёр' },
      { id: 'en_m_54', word: 'KITCHEN', syllables: 'KITCH-EN', emoji: '🍳', hint: 'Кухня' },
      { id: 'en_m_55', word: 'TEAPOT', syllables: 'TEA-POT', emoji: '🫖', hint: 'Чайник' },
      { id: 'en_m_56', word: 'FINGER', syllables: 'FIN-GER', emoji: '☝️', hint: 'Палец' },
      { id: 'en_m_57', word: 'THANKS', syllables: 'THANKS', emoji: '💐', hint: 'Спасибо' },
      { id: 'en_m_58', word: 'PLEASE', syllables: 'PLEASE', emoji: '🙏', hint: 'Пожалуйста' },
    ],
    hard: [
      { id: 'en_h_1', word: 'ELEPHANT', syllables: 'EL-E-PHANT', emoji: '🐘', hint: 'Слон' },
      { id: 'en_h_2', word: 'BUTTERFLY', syllables: 'BUT-TER-FLY', emoji: '🦋', hint: 'Бабочка' },
      { id: 'en_h_3', word: 'CROCODILE', syllables: 'CROC-O-DILE', emoji: '🐊', hint: 'Крокодил' },
      { id: 'en_h_4', word: 'DINOSAUR', syllables: 'DI-NO-SAUR', emoji: '🦖', hint: 'Динозавр' },
      { id: 'en_h_5', word: 'STRAWBERRY', syllables: 'STRAW-BER-RY', emoji: '🍓', hint: 'Клубника' },
      { id: 'en_h_6', word: 'WATERMELON', syllables: 'WA-TER-MEL-ON', emoji: '🍉', hint: 'Арбуз' },
      { id: 'en_h_7', word: 'PINEAPPLE', syllables: 'PINE-AP-PLE', emoji: '🍍', hint: 'Ананас' },
      { id: 'en_h_8', word: 'CHOCOLATE', syllables: 'CHOC-O-LATE', emoji: '🍫', hint: 'Шоколад' },
      { id: 'en_h_9', word: 'ICE CREAM', syllables: 'ICE CREAM', emoji: '🍦', hint: 'Мороженое' },
      { id: 'en_h_10', word: 'RAINBOW', syllables: 'RAIN-BOW', emoji: '🌈', hint: 'Радуга' },
      { id: 'en_h_11', word: 'SUNFLOWER', syllables: 'SUN-FLOW-ER', emoji: '🌻', hint: 'Подсолнух' },
      { id: 'en_h_12', word: 'ASTRONAUT', syllables: 'AS-TRO-NAUT', emoji: '👨‍🚀', hint: 'Космонавт' },
      { id: 'en_h_13', word: 'SPACESHIP', syllables: 'SPACE-SHIP', emoji: '🛸', hint: 'Космический корабль' },
      { id: 'en_h_14', word: 'AIRPLANE', syllables: 'AIR-PLANE', emoji: '✈️', hint: 'Самолёт' },
      { id: 'en_h_15', word: 'BICYCLE', syllables: 'BI-CY-CLE', emoji: '🚲', hint: 'Велосипед' },
      { id: 'en_h_16', word: 'COMPUTER', syllables: 'COM-PU-TER', emoji: '💻', hint: 'Компьютер' },
      { id: 'en_h_17', word: 'KEYBOARD', syllables: 'KEY-BOARD', emoji: '⌨️', hint: 'Клавиатура' },
      { id: 'en_h_18', word: 'UMBRELLA', syllables: 'UM-BREL-LA', emoji: '☂️', hint: 'Зонтик' },
      { id: 'en_h_19', word: 'MOUNTAIN', syllables: 'MOUN-TAIN', emoji: '⛰️', hint: 'Гора' },
      { id: 'en_h_20', word: 'ADVENTURE', syllables: 'AD-VEN-TURE', emoji: '🗺️', hint: 'Приключение' },
      { id: 'en_h_21', word: 'PENGUIN', syllables: 'PEN-GUIN', emoji: '🐧', hint: 'Пингвин' },
      { id: 'en_h_22', word: 'DOLPHIN', syllables: 'DOL-PHIN', emoji: '🐬', hint: 'Дельфин' },
      { id: 'en_h_23', word: 'KANGAROO', syllables: 'KAN-GA-ROO', emoji: '🦘', hint: 'Кенгуру' },
      { id: 'en_h_24', word: 'BIRTHDAY', syllables: 'BIRTH-DAY', emoji: '🎉', hint: 'День рождения' },
      // Длинные слова и фразы из базы печатанья с русским переводом
      { id: 'en_h_25', word: 'SQUIRREL', syllables: 'SQUIR-REL', emoji: '🐿️', hint: 'Белка' },
      { id: 'en_h_26', word: 'HEDGEHOG', syllables: 'HEDGE-HOG', emoji: '🦔', hint: 'Ёжик' },
      { id: 'en_h_27', word: 'CUCUMBER', syllables: 'CU-CUM-BER', emoji: '🥒', hint: 'Огурец' },
      { id: 'en_h_28', word: 'PANCAKES', syllables: 'PAN-CAKES', emoji: '🥞', hint: 'Блинчики' },
      { id: 'en_h_29', word: 'MUSHROOM', syllables: 'MUSH-ROOM', emoji: '🍄', hint: 'Гриб' },
      { id: 'en_h_30', word: 'BACKPACK', syllables: 'BACK-PACK', emoji: '🎒', hint: 'Рюкзак' },
      { id: 'en_h_31', word: 'HELICOPTER', syllables: 'HEL-I-COP-TER', emoji: '🚁', hint: 'Вертолёт' },
      { id: 'en_h_32', word: 'WATERFALL', syllables: 'WA-TER-FALL', emoji: '🌊', hint: 'Водопад' },
      { id: 'en_h_33', word: 'SNOWFLAKE', syllables: 'SNOW-FLAKE', emoji: '❄️', hint: 'Снежинка' },
      { id: 'en_h_34', word: 'SNOWMAN', syllables: 'SNOW-MAN', emoji: '⛄', hint: 'Снеговик' },
      { id: 'en_h_35', word: 'TELEVISION', syllables: 'TEL-E-VI-SION', emoji: '📺', hint: 'Телевизор' },
      { id: 'en_h_36', word: 'TELEPHONE', syllables: 'TEL-E-PHONE', emoji: '📱', hint: 'Телефон' },
      { id: 'en_h_37', word: 'FRIENDSHIP', syllables: 'FRIEND-SHIP', emoji: '🤝', hint: 'Дружба' },
      { id: 'en_h_38', word: 'HAPPINESS', syllables: 'HAP-PI-NESS', emoji: '😊', hint: 'Счастье' },
      { id: 'en_h_39', word: 'WARM MILK', syllables: 'WARM MILK', emoji: '🥛', hint: 'Тёплое молоко' },
      { id: 'en_h_40', word: 'SWEET TEA', syllables: 'SWEET TEA', emoji: '☕', hint: 'Сладкий чай' },
      { id: 'en_h_41', word: 'FRESH FISH', syllables: 'FRESH FISH', emoji: '🐟', hint: 'Свежая рыбка' },
      { id: 'en_h_42', word: 'BEST FRIEND', syllables: 'BEST FRIEND', emoji: '🐾', hint: 'Лучший друг' },
      { id: 'en_h_43', word: 'CUTE KITTEN', syllables: 'CUTE KIT-TEN', emoji: '🐱', hint: 'Милый котёнок' },
      { id: 'en_h_44', word: 'SWEET DREAMS', syllables: 'SWEET DREAMS', emoji: '🌙', hint: 'Сладких снов' },
      { id: 'en_h_45', word: 'SOFT PILLOW', syllables: 'SOFT PIL-LOW', emoji: '🛏️', hint: 'Мягкая подушка' },
      { id: 'en_h_46', word: 'CLEAN PAWS', syllables: 'CLEAN PAWS', emoji: '🫧', hint: 'Чистые лапки' },
      { id: 'en_h_47', word: 'WARM WATER', syllables: 'WARM WA-TER', emoji: '💧', hint: 'Тёплая вода' },
      { id: 'en_h_48', word: 'FUNNY GAME', syllables: 'FUN-NY GAME', emoji: '🎲', hint: 'Весёлая игра' },
      { id: 'en_h_49', word: 'BLUE SKY', syllables: 'BLUE SKY', emoji: '☁️', hint: 'Синее небо' },
      { id: 'en_h_50', word: 'BRIGHT SUN', syllables: 'BRIGHT SUN', emoji: '☀️', hint: 'Яркое солнце' },
      { id: 'en_h_51', word: 'COZY HOME', syllables: 'CO-ZY HOME', emoji: '🏠', hint: 'Уютный дом' },
      { id: 'en_h_52', word: 'GOOD MORNING', syllables: 'GOOD MOR-NING', emoji: '🌅', hint: 'Доброе утро' },
      { id: 'en_h_53', word: 'GOOD NIGHT', syllables: 'GOOD NIGHT', emoji: '🌙', hint: 'Спокойной ночи' },
      { id: 'en_h_54', word: 'THANK YOU', syllables: 'THANK YOU', emoji: '💐', hint: 'Спасибо тебе' },
      { id: 'en_h_55', word: 'HOW ARE YOU', syllables: 'HOW ARE YOU', emoji: '💬', hint: 'Как твои дела' },
      { id: 'en_h_56', word: 'HAPPY BIRTHDAY', syllables: 'HAP-PY BIRTH-DAY', emoji: '🎂', hint: 'С днём рождения' },
    ],
  },
};

const EXTRA_EN_STORY_WORD_TRANSLATIONS: Record<string, string> = {
  i: 'я',
  have: 'имею / у меня есть',
  a: 'один',
  the: 'этот',
  little: 'маленький',
  orange: 'рыжий / апельсин',
  my: 'мой',
  likes: 'любит',
  warm: 'тёплый',
  and: 'и',
  fresh: 'свежий',
  every: 'каждый',
  day: 'день',
  we: 'мы',
  play: 'играем',
  with: 'с',
  in: 'в',
  room: 'комната',
  is: 'есть',
  bright: 'яркий',
  sky: 'небо',
  walk: 'гуляем',
  park: 'парк',
  our: 'наш',
  small: 'маленький',
  sings: 'поёт',
  tall: 'высокий',
  white: 'белый',
  brown: 'бурый / коричневый',
  are: 'являются',
  good: 'хорошие',
  friends: 'друзья',
  has: 'имеет',
  sweet: 'сладкий',
  apples: 'яблоки',
  they: 'они',
  share: 'делятся',
  food: 'еда',
  brave: 'смелый',
  put: 'надел',
  on: 'на',
  space: 'космос',
  suit: 'костюм / скафандр',
  jumped: 'прыгнул',
  into: 'внутрь',
  silver: 'серебристый',
  fast: 'быстрый',
  flew: 'полетел',
  high: 'высоко',
  to: 'к',
  stars: 'звёзды',
  full: 'полон',
  of: 'из',
  magic: 'волшебство',
  big: 'большой',
  planets: 'планеты',
  fell: 'упал / пролился',
  flowers: 'цветы',
  soon: 'вскоре',
  clouds: 'облака / тучи',
  went: 'ушли',
  away: 'прочь',
  colorful: 'разноцветный',
  appeared: 'появилась',
  all: 'все',
  children: 'дети',
  ran: 'побежали',
  outside: 'на улицу',
  see: 'увидеть',
  pretty: 'красивые',
  colors: 'цвета',
  friendly: 'дружелюбный',
  swims: 'плавает',
  deep: 'глубокий',
  ocean: 'океан',
  he: 'он',
  loves: 'любит',
  over: 'над / через',
  waves: 'волны',
  near: 'рядом с',
  sailing: 'парусный',
  kids: 'ребята / дети',
  boat: 'лодка',
  wave: 'машут',
  their: 'своими',
  hands: 'руками',
};

const EN_CATEGORY_ITEMS: Record<string, Array<{ word: string; syllables: string; emoji: string; hint: string }>> = {
  HUNGER: [
    { word: 'TEA', syllables: 'TEA', emoji: '☕', hint: 'Чай' },
    { word: 'EGG', syllables: 'EGG', emoji: '🥚', hint: 'Яйцо' },
    { word: 'PIE', syllables: 'PIE', emoji: '🥧', hint: 'Пирог' },
    { word: 'MILK', syllables: 'MILK', emoji: '🥛', hint: 'Молоко' },
    { word: 'SOUP', syllables: 'SOUP', emoji: '🥣', hint: 'Суп' },
    { word: 'FISH', syllables: 'FISH', emoji: '🐟', hint: 'Рыба' },
    { word: 'CAKE', syllables: 'CAKE', emoji: '🎂', hint: 'Торт' },
    { word: 'RICE', syllables: 'RICE', emoji: '🍚', hint: 'Рис' },
    { word: 'MEAT', syllables: 'MEAT', emoji: '🥩', hint: 'Мясо' },
    { word: 'PEAR', syllables: 'PEAR', emoji: '🍐', hint: 'Груша' },
    { word: 'PLUM', syllables: 'PLUM', emoji: '🍑', hint: 'Слива' },
    { word: 'APPLE', syllables: 'AP-PLE', emoji: '🍎', hint: 'Яблоко' },
    { word: 'BREAD', syllables: 'BREAD', emoji: '🍞', hint: 'Хлеб' },
    { word: 'JUICE', syllables: 'JUICE', emoji: '🧃', hint: 'Сок' },
    { word: 'PIZZA', syllables: 'PIZ-ZA', emoji: '🍕', hint: 'Пицца' },
    { word: 'HONEY', syllables: 'HON-EY', emoji: '🍯', hint: 'Мёд' },
    { word: 'MELON', syllables: 'MEL-ON', emoji: '🍈', hint: 'Дыня' },
    { word: 'BANANA', syllables: 'BA-NA-NA', emoji: '🍌', hint: 'Банан' },
    { word: 'ORANGE', syllables: 'OR-ANGE', emoji: '🍊', hint: 'Апельсин' },
    { word: 'CHEESE', syllables: 'CHEESE', emoji: '🧀', hint: 'Сыр' },
    { word: 'CARROT', syllables: 'CAR-ROT', emoji: '🥕', hint: 'Морковь' },
    { word: 'COOKIE', syllables: 'COOK-IE', emoji: '🍪', hint: 'Печенье' },
    { word: 'CHERRY', syllables: 'CHER-RY', emoji: '🍒', hint: 'Вишня' },
    { word: 'POTATO', syllables: 'PO-TA-TO', emoji: '🥔', hint: 'Картошка' },
    { word: 'TOMATO', syllables: 'TO-MA-TO', emoji: '🍅', hint: 'Помидор' },
    { word: 'PANCAKES', syllables: 'PAN-CAKES', emoji: '🥞', hint: 'Блинчики' },
    { word: 'CUCUMBER', syllables: 'CU-CUM-BER', emoji: '🥒', hint: 'Огурец' },
    { word: 'SANDWICH', syllables: 'SAND-WICH', emoji: '🥪', hint: 'Бутерброд' },
    { word: 'CHOCOLATE', syllables: 'CHOC-O-LATE', emoji: '🍫', hint: 'Шоколад' },
    { word: 'PINEAPPLE', syllables: 'PINE-AP-PLE', emoji: '🍍', hint: 'Ананас' },
    { word: 'STRAWBERRY', syllables: 'STRAW-BER-RY', emoji: '🍓', hint: 'Клубника' },
    { word: 'WATERMELON', syllables: 'WA-TER-MEL-ON', emoji: '🍉', hint: 'Арбуз' },
    { word: 'WARM MILK', syllables: 'WARM MILK', emoji: '🥛', hint: 'Тёплое молоко' },
    { word: 'SWEET TEA', syllables: 'SWEET TEA', emoji: '☕', hint: 'Сладкий чай' },
    { word: 'FRESH FISH', syllables: 'FRESH FISH', emoji: '🐟', hint: 'Свежая рыбка' },
    { word: 'TASTY CAKE', syllables: 'TAS-TY CAKE', emoji: '🎂', hint: 'Вкусный торт' },
    { word: 'DRINK WARM MILK', syllables: 'DRINK WARM MILK', emoji: '🥛', hint: 'Пить тёплое молоко' },
    { word: 'EAT SWEET APPLE', syllables: 'EAT SWEET AP-PLE', emoji: '🍎', hint: 'Кушать сладкое яблоко' },
    { word: 'BAKE TASTY PIE', syllables: 'BAKE TAS-TY PIE', emoji: '🥧', hint: 'Испечь вкусный пирог' },
  ],
  LOVE: [
    { word: 'HUG', syllables: 'HUG', emoji: '🤗', hint: 'Объятие' },
    { word: 'CAT', syllables: 'CAT', emoji: '🐱', hint: 'Котик' },
    { word: 'JOY', syllables: 'JOY', emoji: '✨', hint: 'Радость' },
    { word: 'LOVE', syllables: 'LOVE', emoji: '❤️', hint: 'Любовь' },
    { word: 'KIND', syllables: 'KIND', emoji: '💖', hint: 'Добрый' },
    { word: 'CUTE', syllables: 'CUTE', emoji: '🥰', hint: 'Милый' },
    { word: 'CARE', syllables: 'CARE', emoji: '🤲', hint: 'Забота' },
    { word: 'HEART', syllables: 'HEART', emoji: '💗', hint: 'Сердце' },
    { word: 'SMILE', syllables: 'SMILE', emoji: '😊', hint: 'Улыбка' },
    { word: 'KITTEN', syllables: 'KIT-TEN', emoji: '🐈', hint: 'Котёнок' },
    { word: 'FRIEND', syllables: 'FRIEND', emoji: '🤝', hint: 'Друг' },
    { word: 'FAMILY', syllables: 'FAM-I-LY', emoji: '👨‍👩‍👧', hint: 'Семья' },
    { word: 'TENDER', syllables: 'TEN-DER', emoji: '🌸', hint: 'Нежный' },
    { word: 'KINDNESS', syllables: 'KIND-NESS', emoji: '💝', hint: 'Доброта' },
    { word: 'SUNSHINE', syllables: 'SUN-SHINE', emoji: '☀️', hint: 'Солнышко' },
    { word: 'FRIENDSHIP', syllables: 'FRIEND-SHIP', emoji: '🤝', hint: 'Дружба' },
    { word: 'HAPPINESS', syllables: 'HAP-PI-NESS', emoji: '🥰', hint: 'Счастье' },
    { word: 'BEST FRIEND', syllables: 'BEST FRIEND', emoji: '🐾', hint: 'Лучший друг' },
    { word: 'CUTE KITTEN', syllables: 'CUTE KIT-TEN', emoji: '🐱', hint: 'Милый котёнок' },
    { word: 'KIND HEART', syllables: 'KIND HEART', emoji: '💖', hint: 'Доброе сердце' },
    { word: 'WARM SMILE', syllables: 'WARM SMILE', emoji: '😊', hint: 'Тёплая улыбка' },
    { word: 'HUG CUTE KITTEN', syllables: 'HUG CUTE KIT-TEN', emoji: '🐱', hint: 'Обнять милого котёнка' },
    { word: 'LOVE MY FAMILY', syllables: 'LOVE MY FAM-I-LY', emoji: '❤️', hint: 'Люблю свою семью' },
    { word: 'PET SOFT PAWS', syllables: 'PET SOFT PAWS', emoji: '🐾', hint: 'Гладить мягкие лапки' },
  ],
  SLEEP: [
    { word: 'BED', syllables: 'BED', emoji: '🛏️', hint: 'Кровать' },
    { word: 'NAP', syllables: 'NAP', emoji: '💤', hint: 'Дремать' },
    { word: 'MOON', syllables: 'MOON', emoji: '🌙', hint: 'Луна' },
    { word: 'STAR', syllables: 'STAR', emoji: '⭐', hint: 'Звезда' },
    { word: 'REST', syllables: 'REST', emoji: '😌', hint: 'Отдых' },
    { word: 'SLEEP', syllables: 'SLEEP', emoji: '😴', hint: 'Сон / Спать' },
    { word: 'NIGHT', syllables: 'NIGHT', emoji: '🌑', hint: 'Ночь' },
    { word: 'DREAM', syllables: 'DREAM', emoji: '💭', hint: 'Сон / Мечта' },
    { word: 'QUIET', syllables: 'QUI-ET', emoji: '🤫', hint: 'Тихий' },
    { word: 'PILLOW', syllables: 'PIL-LOW', emoji: '🛏️', hint: 'Подушка' },
    { word: 'SLEEPY', syllables: 'SLEEP-Y', emoji: '🥱', hint: 'Сонный' },
    { word: 'CRADLE', syllables: 'CRA-DLE', emoji: '🛸', hint: 'Колыбель' },
    { word: 'BLANKET', syllables: 'BLAN-KET', emoji: '🧣', hint: 'Одеяло' },
    { word: 'LULLABY', syllables: 'LUL-LA-BY', emoji: '🎵', hint: 'Колыбельная' },
    { word: 'BEDTIME', syllables: 'BED-TIME', emoji: '🕰️', hint: 'Время сна' },
    { word: 'STARLIGHT', syllables: 'STAR-LIGHT', emoji: '✨', hint: 'Свет звёзд' },
    { word: 'MIDNIGHT', syllables: 'MID-NIGHT', emoji: '🌌', hint: 'Полночь' },
    { word: 'SWEET DREAMS', syllables: 'SWEET DREAMS', emoji: '🌙', hint: 'Сладких снов' },
    { word: 'SOFT PILLOW', syllables: 'SOFT PIL-LOW', emoji: '🛏️', hint: 'Мягкая подушка' },
    { word: 'WARM BLANKET', syllables: 'WARM BLAN-KET', emoji: '🧣', hint: 'Тёплое одеяло' },
    { word: 'QUIET NIGHT', syllables: 'QUI-ET NIGHT', emoji: '🌌', hint: 'Тихая ночь' },
    { word: 'SLEEP ON PILLOW', syllables: 'SLEEP ON PIL-LOW', emoji: '😴', hint: 'Спать на подушке' },
    { word: 'SEE SWEET DREAMS', syllables: 'SEE SWEET DREAMS', emoji: '💭', hint: 'Видеть сладкие сны' },
    { word: 'STARS SHINE BRIGHT', syllables: 'STARS SHINE BRIGHT', emoji: '⭐', hint: 'Звёзды ярко светят' },
  ],
  CLEAN: [
    { word: 'TUB', syllables: 'TUB', emoji: '🛁', hint: 'Ванна' },
    { word: 'WET', syllables: 'WET', emoji: '💧', hint: 'Мокрый' },
    { word: 'SOAP', syllables: 'SOAP', emoji: '🧼', hint: 'Мыло' },
    { word: 'BATH', syllables: 'BATH', emoji: '🛁', hint: 'Купание' },
    { word: 'WASH', syllables: 'WASH', emoji: '🚿', hint: 'Мыть' },
    { word: 'FOAM', syllables: 'FOAM', emoji: '🫧', hint: 'Пена' },
    { word: 'COMB', syllables: 'COMB', emoji: '🪮', hint: 'Расчёска' },
    { word: 'CLEAN', syllables: 'CLEAN', emoji: '✨', hint: 'Чистый' },
    { word: 'WATER', syllables: 'WA-TER', emoji: '💧', hint: 'Вода' },
    { word: 'TOWEL', syllables: 'TOW-EL', emoji: '🧖', hint: 'Полотенце' },
    { word: 'BRUSH', syllables: 'BRUSH', emoji: '🪥', hint: 'Щётка' },
    { word: 'SHOWER', syllables: 'SHOW-ER', emoji: '🚿', hint: 'Душ' },
    { word: 'SPONGE', syllables: 'SPONGE', emoji: '🧽', hint: 'Губка' },
    { word: 'BUBBLES', syllables: 'BUB-BLES', emoji: '🫧', hint: 'Пузырьки' },
    { word: 'SHAMPOO', syllables: 'SHAM-POO', emoji: '🧴', hint: 'Шампунь' },
    { word: 'SPARKLE', syllables: 'SPAR-KLE', emoji: '✨', hint: 'Блестеть' },
    { word: 'BATHROOM', syllables: 'BATH-ROOM', emoji: '🛁', hint: 'Ванная комната' },
    { word: 'TOOTHBRUSH', syllables: 'TOOTH-BRUSH', emoji: '🪥', hint: 'Зубная щётка' },
    { word: 'CLEAN PAWS', syllables: 'CLEAN PAWS', emoji: '🐾', hint: 'Чистые лапки' },
    { word: 'WARM WATER', syllables: 'WARM WA-TER', emoji: '💧', hint: 'Тёплая вода' },
    { word: 'SOFT TOWEL', syllables: 'SOFT TOW-EL', emoji: '🧖', hint: 'Мягкое полотенце' },
    { word: 'WHITE FOAM', syllables: 'WHITE FOAM', emoji: '🫧', hint: 'Белая пена' },
    { word: 'WASH LITTLE PAWS', syllables: 'WASH LIT-TLE PAWS', emoji: '🧼', hint: 'Мыть маленькие лапки' },
    { word: 'TAKE WARM BATH', syllables: 'TAKE WARM BATH', emoji: '🛁', hint: 'Принять тёплую ванну' },
    { word: 'BRUSH SOFT FUR', syllables: 'BRUSH SOFT FUR', emoji: '🪮', hint: 'Причесать мягкую шёрстку' },
  ],
  HAPPINESS: [
    { word: 'TOY', syllables: 'TOY', emoji: '🧸', hint: 'Игрушка' },
    { word: 'RUN', syllables: 'RUN', emoji: '🏃', hint: 'Бег' },
    { word: 'FUN', syllables: 'FUN', emoji: '🎉', hint: 'Веселье' },
    { word: 'BALL', syllables: 'BALL', emoji: '⚽', hint: 'Мяч' },
    { word: 'GAME', syllables: 'GAME', emoji: '🎲', hint: 'Игра' },
    { word: 'SONG', syllables: 'SONG', emoji: '🎵', hint: 'Песня' },
    { word: 'JUMP', syllables: 'JUMP', emoji: '🦘', hint: 'Прыжок' },
    { word: 'PLAY', syllables: 'PLAY', emoji: '🎮', hint: 'Играть' },
    { word: 'DANCE', syllables: 'DANCE', emoji: '💃', hint: 'Танец' },
    { word: 'LAUGH', syllables: 'LAUGH', emoji: '😄', hint: 'Смех' },
    { word: 'PARTY', syllables: 'PAR-TY', emoji: '🥳', hint: 'Праздник' },
    { word: 'PUZZLE', syllables: 'PUZ-ZLE', emoji: '🧩', hint: 'Пазл' },
    { word: 'ROCKET', syllables: 'ROCK-ET', emoji: '🚀', hint: 'Ракета' },
    { word: 'BALLOON', syllables: 'BAL-LOON', emoji: '🎈', hint: 'Шарик' },
    { word: 'BICYCLE', syllables: 'BI-CY-CLE', emoji: '🚲', hint: 'Велосипед' },
    { word: 'RAINBOW', syllables: 'RAIN-BOW', emoji: '🌈', hint: 'Радуга' },
    { word: 'BIRTHDAY', syllables: 'BIRTH-DAY', emoji: '🎂', hint: 'День рождения' },
    { word: 'ADVENTURE', syllables: 'AD-VEN-TURE', emoji: '🗺️', hint: 'Приключение' },
    { word: 'PLAYGROUND', syllables: 'PLAY-GROUND', emoji: '🎠', hint: 'Детская площадка' },
    { word: 'FUNNY GAME', syllables: 'FUN-NY GAME', emoji: '🎲', hint: 'Весёлая игра' },
    { word: 'FAST ROCKET', syllables: 'FAST ROCK-ET', emoji: '🚀', hint: 'Быстрая ракета' },
    { word: 'RED BALLOON', syllables: 'RED BAL-LOON', emoji: '🎈', hint: 'Красный шарик' },
    { word: 'HAPPY DANCE', syllables: 'HAP-PY DANCE', emoji: '💃', hint: 'Весёлый танец' },
    { word: 'PLAY WITH BALL', syllables: 'PLAY WITH BALL', emoji: '⚽', hint: 'Играть с мячиком' },
    { word: 'SING HAPPY SONG', syllables: 'SING HAP-PY SONG', emoji: '🎵', hint: 'Петь весёлую песню' },
    { word: 'JUMP VERY HIGH', syllables: 'JUMP VER-Y HIGH', emoji: '🦘', hint: 'Прыгать очень высоко' },
  ],
  ANIMALS: [
    { word: 'CAT', syllables: 'CAT', emoji: '🐱', hint: 'Кот' },
    { word: 'DOG', syllables: 'DOG', emoji: '🐶', hint: 'Собака' },
    { word: 'FOX', syllables: 'FOX', emoji: '🦊', hint: 'Лиса' },
    { word: 'OWL', syllables: 'OWL', emoji: '🦉', hint: 'Сова' },
    { word: 'COW', syllables: 'COW', emoji: '🐄', hint: 'Корова' },
    { word: 'BEE', syllables: 'BEE', emoji: '🐝', hint: 'Пчела' },
    { word: 'BEAR', syllables: 'BEAR', emoji: '🐻', hint: 'Медведь' },
    { word: 'WOLF', syllables: 'WOLF', emoji: '🐺', hint: 'Волк' },
    { word: 'LION', syllables: 'LI-ON', emoji: '🦁', hint: 'Лев' },
    { word: 'FROG', syllables: 'FROG', emoji: '🐸', hint: 'Лягушка' },
    { word: 'DUCK', syllables: 'DUCK', emoji: '🦆', hint: 'Утка' },
    { word: 'BIRD', syllables: 'BIRD', emoji: '🐦', hint: 'Птица' },
    { word: 'TIGER', syllables: 'TI-GER', emoji: '🐯', hint: 'Тигр' },
    { word: 'PANDA', syllables: 'PAN-DA', emoji: '🐼', hint: 'Панда' },
    { word: 'MOUSE', syllables: 'MOUSE', emoji: '🐭', hint: 'Мышка' },
    { word: 'WHALE', syllables: 'WHALE', emoji: '🐳', hint: 'Кит' },
    { word: 'HORSE', syllables: 'HORSE', emoji: '🐴', hint: 'Лошадь' },
    { word: 'RABBIT', syllables: 'RAB-BIT', emoji: '🐰', hint: 'Кролик' },
    { word: 'MONKEY', syllables: 'MON-KEY', emoji: '🐒', hint: 'Обезьяна' },
    { word: 'TURTLE', syllables: 'TUR-TLE', emoji: '🐢', hint: 'Черепаха' },
    { word: 'PARROT', syllables: 'PAR-ROT', emoji: '🦜', hint: 'Попугай' },
    { word: 'PENGUIN', syllables: 'PEN-GUIN', emoji: '🐧', hint: 'Пингвин' },
    { word: 'DOLPHIN', syllables: 'DOL-PHIN', emoji: '🐬', hint: 'Дельфин' },
    { word: 'GIRAFFE', syllables: 'GI-RAFFE', emoji: '🦒', hint: 'Жираф' },
    { word: 'ELEPHANT', syllables: 'EL-E-PHANT', emoji: '🐘', hint: 'Слон' },
    { word: 'SQUIRREL', syllables: 'SQUIR-REL', emoji: '🐿️', hint: 'Белка' },
    { word: 'HEDGEHOG', syllables: 'HEDGE-HOG', emoji: '🦔', hint: 'Ёжик' },
    { word: 'BUTTERFLY', syllables: 'BUT-TER-FLY', emoji: '🦋', hint: 'Бабочка' },
    { word: 'CROCODILE', syllables: 'CROC-O-DILE', emoji: '🐊', hint: 'Крокодил' },
    { word: 'CLEVER FOX', syllables: 'CLEV-ER FOX', emoji: '🦊', hint: 'Умная лисичка' },
    { word: 'WHITE RABBIT', syllables: 'WHITE RAB-BIT', emoji: '🐰', hint: 'Белый кролик' },
    { word: 'BRAVE LION', syllables: 'BRAVE LI-ON', emoji: '🦁', hint: 'Храбрый лев' },
    { word: 'HAPPY LITTLE PUPPY', syllables: 'HAP-PY LIT-TLE PUP-PY', emoji: '🐕', hint: 'Весёлый маленький щенок' },
    { word: 'DOLPHIN SWIMS FAST', syllables: 'DOL-PHIN SWIMS FAST', emoji: '🐬', hint: 'Дельфин быстро плывёт' },
  ],
  PROFESSIONS: [
    { word: 'VET', syllables: 'VET', emoji: '🩺', hint: 'Ветеринар' },
    { word: 'COOK', syllables: 'COOK', emoji: '👨‍🍳', hint: 'Повар' },
    { word: 'CHEF', syllables: 'CHEF', emoji: '🍲', hint: 'Шеф-повар' },
    { word: 'PILOT', syllables: 'PI-LOT', emoji: '👨‍✈️', hint: 'Пилот' },
    { word: 'CLOWN', syllables: 'CLOWN', emoji: '🤡', hint: 'Клоун' },
    { word: 'NURSE', syllables: 'NURSE', emoji: '👩‍⚕️', hint: 'Медсестра' },
    { word: 'BAKER', syllables: 'BAK-ER', emoji: '🥖', hint: 'Пекарь' },
    { word: 'DOCTOR', syllables: 'DOC-TOR', emoji: '👨‍⚕️', hint: 'Врач' },
    { word: 'ARTIST', syllables: 'ART-IST', emoji: '🎨', hint: 'Художник' },
    { word: 'DRIVER', syllables: 'DRIV-ER', emoji: '🚌', hint: 'Водитель' },
    { word: 'FARMER', syllables: 'FARM-ER', emoji: '🧑‍🌾', hint: 'Фермер' },
    { word: 'SINGER', syllables: 'SING-ER', emoji: '🎤', hint: 'Певец' },
    { word: 'TEACHER', syllables: 'TEACH-ER', emoji: '👩‍🏫', hint: 'Учитель' },
    { word: 'BUILDER', syllables: 'BUILD-ER', emoji: '👷', hint: 'Строитель' },
    { word: 'CAPTAIN', syllables: 'CAP-TAIN', emoji: '⚓', hint: 'Капитан' },
    { word: 'PAINTER', syllables: 'PAINT-ER', emoji: '🖌️', hint: 'Художник' },
    { word: 'ENGINEER', syllables: 'EN-GI-NEER', emoji: '⚙️', hint: 'Инженер' },
    { word: 'MAGICIAN', syllables: 'MA-GI-CIAN', emoji: '🎩', hint: 'Фокусник' },
    { word: 'SCIENTIST', syllables: 'SCI-EN-TIST', emoji: '🔬', hint: 'Учёный' },
    { word: 'ASTRONAUT', syllables: 'AS-TRO-NAUT', emoji: '👨‍🚀', hint: 'Космонавт' },
    { word: 'KIND DOCTOR', syllables: 'KIND DOC-TOR', emoji: '👨‍⚕️', hint: 'Добрый доктор' },
    { word: 'BRAVE PILOT', syllables: 'BRAVE PI-LOT', emoji: '👨‍✈️', hint: 'Смелый пилот' },
    { word: 'WISE TEACHER', syllables: 'WISE TEACH-ER', emoji: '👩‍🏫', hint: 'Мудрый учитель' },
    { word: 'PILOT FLIES PLANE', syllables: 'PI-LOT FLIES PLANE', emoji: '✈️', hint: 'Пилот ведёт самолёт' },
    { word: 'CHEF COOKS DINNER', syllables: 'CHEF COOKS DIN-NER', emoji: '👨‍🍳', hint: 'Повар готовит обед' },
  ],
  EMOTIONS: [
    { word: 'JOY', syllables: 'JOY', emoji: '😄', hint: 'Радость' },
    { word: 'SHY', syllables: 'SHY', emoji: '😳', hint: 'Скромный' },
    { word: 'CALM', syllables: 'CALM', emoji: '😌', hint: 'Спокойный' },
    { word: 'GLAD', syllables: 'GLAD', emoji: '😊', hint: 'Рад' },
    { word: 'KIND', syllables: 'KIND', emoji: '💖', hint: 'Добрый' },
    { word: 'HAPPY', syllables: 'HAP-PY', emoji: '🥳', hint: 'Счастливый' },
    { word: 'BRAVE', syllables: 'BRAVE', emoji: '🦁', hint: 'Смелый' },
    { word: 'PROUD', syllables: 'PROUD', emoji: '🌟', hint: 'Гордый' },
    { word: 'SMILE', syllables: 'SMILE', emoji: '😊', hint: 'Улыбка' },
    { word: 'LAUGH', syllables: 'LAUGH', emoji: '😂', hint: 'Смех' },
    { word: 'GENTLE', syllables: 'GEN-TLE', emoji: '🌸', hint: 'Нежный' },
    { word: 'JOYFUL', syllables: 'JOY-FUL', emoji: '🎉', hint: 'Радостный' },
    { word: 'CARING', syllables: 'CAR-ING', emoji: '🤗', hint: 'Заботливый' },
    { word: 'CHEERFUL', syllables: 'CHEER-FUL', emoji: '☀️', hint: 'Бодрый / Весёлый' },
    { word: 'FRIENDLY', syllables: 'FRIEND-LY', emoji: '🤝', hint: 'Дружелюбный' },
    { word: 'SURPRISE', syllables: 'SUR-PRISE', emoji: '🎁', hint: 'Сюрприз / Удивление' },
    { word: 'HAPPINESS', syllables: 'HAP-PI-NESS', emoji: '🥰', hint: 'Счастье' },
    { word: 'BRIGHT SMILE', syllables: 'BRIGHT SMILE', emoji: '😊', hint: 'Яркая улыбка' },
    { word: 'HAPPY LAUGH', syllables: 'HAP-PY LAUGH', emoji: '😄', hint: 'Звонкий смех' },
    { word: 'GREAT MOOD', syllables: 'GREAT MOOD', emoji: '🌈', hint: 'Отличное настроение' },
    { word: 'SHARE HAPPY SMILE', syllables: 'SHARE HAP-PY SMILE', emoji: '😊', hint: 'Подарить радостную улыбку' },
  ],
  NATURE: [
    { word: 'SUN', syllables: 'SUN', emoji: '☀️', hint: 'Солнце' },
    { word: 'SKY', syllables: 'SKY', emoji: '☁️', hint: 'Небо' },
    { word: 'SEA', syllables: 'SEA', emoji: '🌊', hint: 'Море' },
    { word: 'TREE', syllables: 'TREE', emoji: '🌳', hint: 'Дерево' },
    { word: 'RAIN', syllables: 'RAIN', emoji: '🌧️', hint: 'Дождь' },
    { word: 'SNOW', syllables: 'SNOW', emoji: '❄️', hint: 'Снег' },
    { word: 'WIND', syllables: 'WIND', emoji: '🌬️', hint: 'Ветер' },
    { word: 'LAKE', syllables: 'LAKE', emoji: '💧', hint: 'Озеро' },
    { word: 'LEAF', syllables: 'LEAF', emoji: '🍃', hint: 'Листок' },
    { word: 'RIVER', syllables: 'RIV-ER', emoji: '🏞️', hint: 'Река' },
    { word: 'CLOUD', syllables: 'CLOUD', emoji: '☁️', hint: 'Облако' },
    { word: 'GRASS', syllables: 'GRASS', emoji: '🌿', hint: 'Трава' },
    { word: 'OCEAN', syllables: 'O-CEAN', emoji: '🌊', hint: 'Океан' },
    { word: 'FLOWER', syllables: 'FLOW-ER', emoji: '🌸', hint: 'Цветок' },
    { word: 'FOREST', syllables: 'FOR-EST', emoji: '🌲', hint: 'Лес' },
    { word: 'SUMMER', syllables: 'SUM-MER', emoji: '🏖️', hint: 'Лето' },
    { word: 'WINTER', syllables: 'WIN-TER', emoji: '⛄', hint: 'Зима' },
    { word: 'SPRING', syllables: 'SPRING', emoji: '🌱', hint: 'Весна' },
    { word: 'AUTUMN', syllables: 'AU-TUMN', emoji: '🍂', hint: 'Осень' },
    { word: 'RAINBOW', syllables: 'RAIN-BOW', emoji: '🌈', hint: 'Радуга' },
    { word: 'MOUNTAIN', syllables: 'MOUN-TAIN', emoji: '⛰️', hint: 'Гора' },
    { word: 'SUNFLOWER', syllables: 'SUN-FLOW-ER', emoji: '🌻', hint: 'Подсолнух' },
    { word: 'WATERFALL', syllables: 'WA-TER-FALL', emoji: '🌊', hint: 'Водопад' },
    { word: 'SNOWFLAKE', syllables: 'SNOW-FLAKE', emoji: '❄️', hint: 'Снежинка' },
    { word: 'BLUE SKY', syllables: 'BLUE SKY', emoji: '☁️', hint: 'Синее небо' },
    { word: 'BRIGHT SUN', syllables: 'BRIGHT SUN', emoji: '☀️', hint: 'Яркое солнце' },
    { word: 'GREEN FOREST', syllables: 'GREEN FOR-EST', emoji: '🌲', hint: 'Зелёный лес' },
    { word: 'BRIGHT SUN SHINES', syllables: 'BRIGHT SUN SHINES', emoji: '☀️', hint: 'Яркое солнце светит' },
    { word: 'BIRDS SING SONGS', syllables: 'BIRDS SING SONGS', emoji: '🐦', hint: 'Птички поют песни' },
  ],
  HOUSE: [
    { word: 'CUP', syllables: 'CUP', emoji: '☕', hint: 'Чашка' },
    { word: 'KEY', syllables: 'KEY', emoji: '🔑', hint: 'Ключ' },
    { word: 'RUG', syllables: 'RUG', emoji: '🧶', hint: 'Коврик' },
    { word: 'HOME', syllables: 'HOME', emoji: '🏠', hint: 'Дом' },
    { word: 'DOOR', syllables: 'DOOR', emoji: '🚪', hint: 'Дверь' },
    { word: 'LAMP', syllables: 'LAMP', emoji: '💡', hint: 'Лампа' },
    { word: 'SOFA', syllables: 'SO-FA', emoji: '🛋️', hint: 'Диван' },
    { word: 'ROOM', syllables: 'ROOM', emoji: '🏠', hint: 'Комната' },
    { word: 'TABLE', syllables: 'TA-BLE', emoji: '🪑', hint: 'Стол' },
    { word: 'CHAIR', syllables: 'CHAIR', emoji: '🪑', hint: 'Стул' },
    { word: 'CLOCK', syllables: 'CLOCK', emoji: '⏰', hint: 'Часы' },
    { word: 'SPOON', syllables: 'SPOON', emoji: '🥄', hint: 'Ложка' },
    { word: 'PLATE', syllables: 'PLATE', emoji: '🍽️', hint: 'Тарелка' },
    { word: 'WINDOW', syllables: 'WIN-DOW', emoji: '🪟', hint: 'Окно' },
    { word: 'MIRROR', syllables: 'MIR-ROR', emoji: '🪞', hint: 'Зеркало' },
    { word: 'CARPET', syllables: 'CAR-PET', emoji: '🧶', hint: 'Ковёр' },
    { word: 'TEAPOT', syllables: 'TEA-POT', emoji: '🫖', hint: 'Чайник' },
    { word: 'KITCHEN', syllables: 'KITCH-EN', emoji: '🍳', hint: 'Кухня' },
    { word: 'BEDROOM', syllables: 'BED-ROOM', emoji: '🛏️', hint: 'Спальня' },
    { word: 'BALCONY', syllables: 'BAL-CO-NY', emoji: '🏡', hint: 'Балкон' },
    { word: 'BOOKSHELF', syllables: 'BOOK-SHELF', emoji: '📚', hint: 'Книжная полка' },
    { word: 'TELEVISION', syllables: 'TEL-E-VI-SION', emoji: '📺', hint: 'Телевизор' },
    { word: 'COZY HOME', syllables: 'CO-ZY HOME', emoji: '🏠', hint: 'Уютный дом' },
    { word: 'WARM KITCHEN', syllables: 'WARM KITCH-EN', emoji: '🍳', hint: 'Тёплая кухня' },
    { word: 'CLEAN WINDOW', syllables: 'CLEAN WIN-DOW', emoji: '🪟', hint: 'Чистое окно' },
    { word: 'MY COZY ROOM', syllables: 'MY CO-ZY ROOM', emoji: '🏠', hint: 'Моя уютная комната' },
  ],
  BODY: [
    { word: 'PAW', syllables: 'PAW', emoji: '🐾', hint: 'Лапка' },
    { word: 'EYE', syllables: 'EYE', emoji: '👁️', hint: 'Глаз' },
    { word: 'EAR', syllables: 'EAR', emoji: '👂', hint: 'Ухо' },
    { word: 'LEG', syllables: 'LEG', emoji: '🦵', hint: 'Нога' },
    { word: 'HAND', syllables: 'HAND', emoji: '✋', hint: 'Рука' },
    { word: 'NOSE', syllables: 'NOSE', emoji: '👃', hint: 'Нос' },
    { word: 'EYES', syllables: 'EYES', emoji: '👀', hint: 'Глаза' },
    { word: 'EARS', syllables: 'EARS', emoji: '👂', hint: 'Уши' },
    { word: 'TAIL', syllables: 'TAIL', emoji: '🐈', hint: 'Хвост' },
    { word: 'FACE', syllables: 'FACE', emoji: '😊', hint: 'Лицо' },
    { word: 'TOOTH', syllables: 'TOOTH', emoji: '🦷', hint: 'Зуб' },
    { word: 'CHEEK', syllables: 'CHEEK', emoji: '☺️', hint: 'Щёчка' },
    { word: 'HEART', syllables: 'HEART', emoji: '❤️', hint: 'Сердце' },
    { word: 'FINGER', syllables: 'FIN-GER', emoji: '☝️', hint: 'Палец' },
    { word: 'ELBOW', syllables: 'EL-BOW', emoji: '💪', hint: 'Локоть' },
    { word: 'WHISKERS', syllables: 'WHIS-KERS', emoji: '🐱', hint: 'Усики' },
    { word: 'SHOULDER', syllables: 'SHOUL-DER', emoji: '💪', hint: 'Плечо' },
    { word: 'SOFT PAWS', syllables: 'SOFT PAWS', emoji: '🐾', hint: 'Мягкие лапки' },
    { word: 'FLUFFY TAIL', syllables: 'FLUF-FY TAIL', emoji: '🐈', hint: 'Пушистый хвост' },
    { word: 'GREEN EYES', syllables: 'GREEN EYES', emoji: '🐱', hint: 'Зелёные глазки' },
    { word: 'CUTE LITTLE NOSE', syllables: 'CUTE LIT-TLE NOSE', emoji: '👃', hint: 'Милый маленький носик' },
  ],
  COMMUNICATION: [
    { word: 'YES', syllables: 'YES', emoji: '👍', hint: 'Да' },
    { word: 'BYE', syllables: 'BYE', emoji: '🙋', hint: 'Пока' },
    { word: 'WORD', syllables: 'WORD', emoji: '💬', hint: 'Слово' },
    { word: 'TALK', syllables: 'TALK', emoji: '🗣️', hint: 'Разговор' },
    { word: 'CHAT', syllables: 'CHAT', emoji: '💬', hint: 'Беседа' },
    { word: 'HELLO', syllables: 'HEL-LO', emoji: '👋', hint: 'Привет' },
    { word: 'VOICE', syllables: 'VOICE', emoji: '🎙️', hint: 'Голос' },
    { word: 'STORY', syllables: 'STO-RY', emoji: '📖', hint: 'История / Сказка' },
    { word: 'THANKS', syllables: 'THANKS', emoji: '💐', hint: 'Спасибо' },
    { word: 'PLEASE', syllables: 'PLEASE', emoji: '🙏', hint: 'Пожалуйста' },
    { word: 'ANSWER', syllables: 'AN-SWER', emoji: '💡', hint: 'Ответ' },
    { word: 'LETTER', syllables: 'LET-TER', emoji: '✉️', hint: 'Письмо' },
    { word: 'WELCOME', syllables: 'WEL-COME', emoji: '🤗', hint: 'Добро пожаловать' },
    { word: 'MESSAGE', syllables: 'MES-SAGE', emoji: '📩', hint: 'Сообщение' },
    { word: 'QUESTION', syllables: 'QUES-TION', emoji: '❓', hint: 'Вопрос' },
    { word: 'GREETING', syllables: 'GREET-ING', emoji: '👋', hint: 'Приветствие' },
    { word: 'TELEPHONE', syllables: 'TEL-E-PHONE', emoji: '📱', hint: 'Телефон' },
    { word: 'THANK YOU', syllables: 'THANK YOU', emoji: '💐', hint: 'Спасибо тебе' },
    { word: 'GOOD MORNING', syllables: 'GOOD MOR-NING', emoji: '🌅', hint: 'Доброе утро' },
    { word: 'GOOD NIGHT', syllables: 'GOOD NIGHT', emoji: '🌙', hint: 'Спокойной ночи' },
    { word: 'HELLO FRIEND', syllables: 'HEL-LO FRIEND', emoji: '👋', hint: 'Привет, друг' },
    { word: 'HOW ARE YOU', syllables: 'HOW ARE YOU', emoji: '💬', hint: 'Как твои дела' },
    { word: 'SEE YOU SOON', syllables: 'SEE YOU SOON', emoji: '🙋', hint: 'До скорой встречи' },
  ],
};

export type CatStageForReading =
  | 'baby'
  | 'kitten'
  | 'teen'
  | 'adult'
  | 'grown'
  | 'smart'
  | 'master'
  | 'cosmic';

function filterWordStringsByCatStage(list: string[], stage: CatStageForReading): string[] {
  const countWords = (w: string) => w.trim().split(/\s+/).length;
  let filtered: string[] = [];

  if (stage === 'baby') {
    filtered = list.filter((w) => countWords(w) === 1 && w.length <= 3);
  } else if (stage === 'kitten') {
    filtered = list.filter((w) => countWords(w) === 1 && w.length >= 4 && w.length <= 5);
  } else if (stage === 'teen') {
    filtered = list.filter((w) => countWords(w) === 1 && w.length >= 5 && w.length <= 7);
  } else if (stage === 'adult') {
    filtered = list.filter((w) => countWords(w) === 1 && w.length >= 6 && w.length <= 8);
  } else if (stage === 'grown') {
    filtered = list.filter((w) => countWords(w) === 1 && w.length >= 8);
  } else if (stage === 'smart') {
    filtered = list.filter((w) => (countWords(w) === 1 && w.length >= 8) || countWords(w) === 2);
  } else if (stage === 'master') {
    filtered = list.filter((w) => countWords(w) === 2);
  } else if (stage === 'cosmic') {
    filtered = list.filter((w) => countWords(w) === 3);
  }

  if (filtered.length === 0) {
    if (stage === 'cosmic' || stage === 'master') {
      filtered = list.filter((w) => countWords(w) >= 2);
    }
    if (filtered.length === 0) {
      filtered = list.filter((w) => countWords(w) === 1 && w.length >= 6);
    }
    if (filtered.length === 0) {
      filtered = list;
    }
  }
  return filtered;
}

export function getReadingWordsForCatStage(
  category: string,
  stage: CatStageForReading,
  lang: ReadingLanguage
): ReadingWordItem[] {
  const catKey = (category || 'HUNGER').toUpperCase();
  const fallbackEmoji = CATEGORY_FALLBACK_EMOJIS[catKey] || '🐾';

  if (lang === 'en') {
    const sourceItems =
      EN_CATEGORY_ITEMS[catKey] ||
      EN_CATEGORY_ITEMS.HUNGER;
    const matchedWords = new Set(
      filterWordStringsByCatStage(
        sourceItems.map((it) => it.word),
        stage
      )
    );
    return sourceItems
      .filter((it) => matchedWords.has(it.word))
      .map((it, idx) => ({
        id: `en_${catKey}_${stage}_${idx}`,
        word: it.word,
        syllables: it.syllables,
        emoji: it.emoji || fallbackEmoji,
        hint: it.hint,
      }));
  }

  const ruList = WORD_DATABASE[catKey] || WORD_DATABASE.HUNGER;
  const filteredRu = filterWordStringsByCatStage(ruList, stage);
  return filteredRu.map((rawWord, idx) => {
    const cleanWord = rawWord.trim().toUpperCase();
    return {
      id: `ru_${catKey}_${stage}_${idx}`,
      word: cleanWord,
      syllables: formatSyllables(cleanWord) || cleanWord,
      emoji: WORD_EMOJIS[cleanWord] || fallbackEmoji,
    };
  });
}

const EN_WORD_TRANSLATION_INDEX: Map<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(EXTRA_EN_STORY_WORD_TRANSLATIONS)) {
    map.set(k.toLowerCase(), v);
  }
  for (const diff of ['easy', 'medium', 'hard'] as ReadingDifficulty[]) {
    for (const item of READING_WORDS.en[diff]) {
      if (item.hint) {
        map.set(item.word.toLowerCase(), item.hint);
      }
    }
  }
  for (const items of Object.values(EN_CATEGORY_ITEMS)) {
    for (const item of items) {
      if (item.hint) {
        map.set(item.word.toLowerCase(), item.hint);
      }
    }
  }
  return map;
})();

export function getEnglishWordTranslation(word: string): string | undefined {
  if (!word) return undefined;
  const clean = word.toLowerCase().replace(/[^a-z\s]/g, '').trim();
  return EN_WORD_TRANSLATION_INDEX.get(clean);
}

export const READING_TEXTS: Record<ReadingLanguage, ReadingStoryItem[]> = {
  ru: [
    {
      id: 'ru_story_1',
      title: 'Рыжий котик и молоко',
      difficulty: 'easy',
      emoji: '🐱',
      text: 'У нас живёт рыжий котик. Утром котик пьёт тёплое молоко. Потом он весело играет с мягким мячиком и громко мурлычет.',
    },
    {
      id: 'ru_story_2',
      title: 'Прогулка в солнечном парке',
      difficulty: 'easy',
      emoji: '🌳',
      text: 'Сегодня светит яркое солнце. Мы пошли гулять в зелёный парк. На ветке дерева пела маленькая птичка, а в траве прыгал кузнечик.',
    },
    {
      id: 'ru_story_3',
      title: 'Дружные зверята в лесу',
      difficulty: 'easy',
      emoji: '🐰',
      text: 'Пушистый зайчик и рыжая белочка — лучшие друзья. Зайчик принёс сладкую морковку, а белочка нашла спелые орехи. Вместе обедать очень вкусно!',
    },
    {
      id: 'ru_story_4',
      title: 'Полёт к далёким звёздам',
      difficulty: 'medium',
      emoji: '🚀',
      text: 'Смелый котёнок надел серебристый скафандр и сел в быструю ракету. Ракета взлетела высоко в тёмное небо к ярким звёздам. Из иллюминатора котёнок увидел голубую Землю и помахал лапкой.',
    },
    {
      id: 'ru_story_5',
      title: 'Разноцветная радуга после дождя',
      difficulty: 'medium',
      emoji: '🌈',
      text: 'Прошёл тёплый летний дождик, и на небе появилась огромная радуга. На листьях блестели чистые капли воды. Дети надели резиновые сапоги и радостно побежали смотреть на красивую радугу.',
    },
    {
      id: 'ru_story_6',
      title: 'Морское путешествие дельфина',
      difficulty: 'medium',
      emoji: '🐬',
      text: 'В синем море плавал добрый дельфин. Он любил высоко прыгать над волнами и догонять белый кораблик. На палубе стояли ребята и весело улыбались морскому другу.',
    },
  ],
  en: [
    {
      id: 'en_story_1',
      title: 'The Little Orange Cat',
      difficulty: 'easy',
      emoji: '🐱',
      text: 'I have a little orange cat. My cat likes warm milk and fresh fish. Every day we play with a blue ball in the room.',
      hint: 'У меня есть маленький рыжий кот. Мой кот любит тёплое молоко и свежую рыбу. Каждый день мы играем с синим мячом в комнате.',
    },
    {
      id: 'en_story_2',
      title: 'A Sunny Day in the Park',
      difficulty: 'easy',
      emoji: '☀️',
      text: 'The sun is bright and the sky is blue. We walk in the green park with our happy dog. A small bird sings in the tall tree.',
      hint: 'Солнце яркое, а небо голубое. Мы гуляем в зелёном парке с нашей весёлой собакой. Маленькая птичка поёт на высоком дереве.',
    },
    {
      id: 'en_story_3',
      title: 'Good Friends in the Forest',
      difficulty: 'easy',
      emoji: '🐰',
      text: 'A white rabbit and a brown bear are good friends. The rabbit has a sweet carrot and the bear has red apples. They share food and smile.',
      hint: 'Белый кролик и бурый медведь — хорошие друзья. У кролика есть сладкая морковка, а у медведя красные яблоки. Они делятся едой и улыбаются.',
    },
    {
      id: 'en_story_4',
      title: 'Space Rocket Adventure',
      difficulty: 'medium',
      emoji: '🚀',
      text: 'The brave kitten put on a space suit and jumped into a silver rocket. The fast rocket flew high to the moon and bright stars. Space is full of magic and big planets.',
      hint: 'Смелый котёнок надел скафандр и прыгнул в серебристую ракету. Быстрая ракета полетела высоко к луне и ярким звёздам. Космос полон волшебства и больших планет.',
    },
    {
      id: 'en_story_5',
      title: 'Rainbow After the Rain',
      difficulty: 'medium',
      emoji: '🌈',
      text: 'Warm summer rain fell on the garden flowers. Soon the clouds went away and a big colorful rainbow appeared in the sky. All the children ran outside to see the pretty colors.',
      hint: 'Тёплый летний дождь пролился на садовые цветы. Вскоре тучи ушли, и в небе появилась большая разноцветная радуга. Все дети выбежали на улицу посмотреть на красивые цвета.',
    },
    {
      id: 'en_story_6',
      title: 'The Friendly Dolphin',
      difficulty: 'medium',
      emoji: '🐬',
      text: 'A friendly dolphin swims in the deep blue ocean. He loves to jump over the waves near a white sailing ship. The happy kids on the boat wave their hands to the dolphin.',
      hint: 'Дружелюбный дельфин плавает в глубоком синем океане. Он любит прыгать через волны рядом с белым парусным кораблём. Счастливые дети на лодке машут руками дельфину.',
    },
  ],
};
