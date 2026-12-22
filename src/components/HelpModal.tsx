import React from 'react';
import {
  HelpCircle,
  X,
  Cat,
  Zap,
  Target,
  BookmarkCheck,
  Gift,
  MessageCircle,
  Shirt,
  Crown,
  Users,
  GraduationCap,
  Trophy,
  Keyboard
} from 'lucide-react';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      translate="no"
      className="notranslate fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 animate-fade-in"
    >
      <div className="bg-white rounded-3xl p-5 sm:p-6 max-w-2xl w-full shadow-2xl border border-slate-200 relative max-h-[88vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть справку"
          className="absolute top-4 right-4 p-2 bg-slate-100 rounded-full hover:bg-slate-200 text-slate-500 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4 pr-8">
          <div className="w-11 h-11 rounded-2xl bg-amber-400 text-white flex items-center justify-center shadow-md flex-shrink-0">
            <HelpCircle className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-800">
              Как играть в «Тайпинг-Котик»
            </h2>
            <p className="text-xs text-slate-500">
              Понятная памятка для новых игроков, детей, родителей и учителей
            </p>
          </div>
        </div>

        <div className="space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
          {/* Study Mode (Teacher & Student) */}
          <div className="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-200 flex items-start gap-3">
            <GraduationCap className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <b className="text-emerald-950 block mb-1">
                🎓 Режим «Учёба» (для учителя или родителя с ребёнком)
              </b>
              • Нажми кнопку <b>«Учёба»</b> в верхней панели: взрослый нажимает <b>«Создать комнату учителя»</b> (появится код из 2 цифр, например <code>42</code>), а ребёнок на своём устройстве вводит этот код и нажимает <b>«Войти к учителю»</b>.<br />
              • <b>Учитель в реальном времени видит всё</b>, что делает ребёнок: текущее слово и набираемые буквы, количество слов за день и всего, уровень котика, выполненные квесты и выученные буквы алфавита.<br />
              • Учитель может переключать ребёнку режимы, отправлять быстрые <b>уведомления на экран с озвучкой</b> (<i>«Давай быстрее!»</i>, <i>«Молодец, отлично печатаешь!»</i>, <i>«Смотри внимательно на буквы!»</i>) и переписываться в учебном чате.<br />
              • <b>Двусторонняя голосовая связь как по телефону (Alt + 3)</b>: нажми на кнопку микрофона или клавиши <b>Alt + 3</b>, чтобы говорить голосом вживую — учитель может объяснить задание, а ребёнок так же по <b>Alt + 3</b> может ответить!
            </div>
          </div>

          {/* Co-op Multiplayer & Global Chat */}
          <div className="p-3.5 bg-indigo-50 rounded-2xl border border-indigo-200 flex items-start gap-3">
            <Users className="w-5 h-5 text-indigo-600 flex-shrink-0 mt-0.5" />
            <div>
              <b className="text-indigo-950 block mb-1">
                🤝 Режим «Кооператив», соревнование с другом и «Общий чат»
              </b>
              • Нажми <b>«Кооператив»</b> в шапке: можно <b>создать комнату</b> (код из 2 цифр), войти к другу по коду или нажать <b>«Случайный игрок»</b>.<br />
              • Сразу после открытия кооператива справа от диалога появляется вкладка <b>«Общий чат»</b> с зелёным огоньком. В ней находятся все игроки, зашедшие в кооператив: там можно познакомиться, озвучить любое сообщение кнопкой <b>🔊</b> и одним нажатием <b>«Создать комнату и позвать в чат»</b> пригласить друга к себе!<br />
              • В одной комнате работают все режимы соревнования: <b>«Скорость текста»</b> и <b>«Марафон слов»</b> начинаются синхронно с обратного отсчёта <b>3, 2, 1</b> (два разноцветных котика бегут к кубку наперегонки!), в <b>«Буквенном спринте»</b> у обоих игроков одинаковые буквы и слова, а вкладка диалога превращается в <b>«Диалог с другом»</b>.
            </div>
          </div>

          {/* Game Modes Overview */}
          <div className="p-3.5 bg-orange-50/80 rounded-2xl border border-orange-200 flex items-start gap-3">
            <Cat className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" />
            <div>
              <b className="text-orange-950 block mb-1">
                🐱 1. «Питомец-Котик» (уход, загадки, примеры, зарядка и темы)
              </b>
              • Печатай слова, чтобы кормить, мыть, укладывать спать и радовать котика. Чтобы заполнить шкалу до 100%, нужно напечатать 15 слов в этой категории.<br />
              • В режиме <b>«🎲 Случайный»</b> (или по быстрым кнопкам 🏃 / 🧮 / 🧩 рядом с котиком) котик даёт <b>90 разных простых детских загадок без повторов</b>, математические примеры и весёлую физкульт-зарядку с <b>двойным опытом (2x XP)</b>!<br />
              • Слева расположен <b>«Шкафчик тем»</b> (Животные, Профессии, Эмоции, Природа, Дом, Тело, Общение), а кнопкой <b>«✍️ Своё»</b> родитель может задать свой список слов для тренировки.
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Speed Text */}
            <div className="p-3 bg-blue-50 rounded-2xl border border-blue-200 flex items-start gap-2.5">
              <Zap className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div>
                <b className="text-blue-950 block mb-0.5">⚡ 2. «Скорость текста»</b>
                Печатай добрые сказки и рассказы на скорость после отсчёта <b>3, 2, 1</b>. Можно выбрать новую сказку или загрузить свой файл <code>.txt</code>.
              </div>
            </div>

            {/* Word Marathon */}
            <div className="p-3 bg-teal-50 rounded-2xl border border-teal-200 flex items-start gap-2.5">
              <Target className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
              <div>
                <b className="text-teal-950 block mb-0.5">🏁 3. «Марафон слов»</b>
                Выбери 10, 25, 50, 100 или своё число слов. Нажми старт (отсчёт <b>3, 2, 1</b>) — котик бежит по дорожке к золотому кубку!
              </div>
            </div>

            {/* Letter Sprint */}
            <div className="p-3 bg-purple-50 rounded-2xl border border-purple-200 flex items-start gap-2.5">
              <BookmarkCheck className="w-5 h-5 text-purple-600 flex-shrink-0 mt-0.5" />
              <div>
                <b className="text-purple-950 block mb-0.5">🔤 4. «Буквенный спринт»</b>
                Два формата: <b>«Случайные буквы»</b> и <b>«Выбор букв (учим алфавит)»</b> — выбери нужные буквы (например: А, О, Д), число слов и время, чтобы учить конкретные буквы!
              </div>
            </div>

            {/* Cat Chat & Friend Chat */}
            <div className="p-3 bg-pink-50 rounded-2xl border border-pink-200 flex items-start gap-2.5">
              <MessageCircle className="w-5 h-5 text-pink-600 flex-shrink-0 mt-0.5" />
              <div>
                <b className="text-pink-950 block mb-0.5">💬 5. «Диалог с котиком / другом»</b>
                Общайся с говорящим котиком или с другом по комнате. Любое сообщение (и своё, и чужое) можно озвучить кнопкой <b>🔊</b> или по <b>Alt + 1</b>!
              </div>
            </div>
          </div>

          {/* Growth, Wardrobe, Quests & Reward */}
          <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200 flex items-start gap-3">
            <Crown className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <b className="text-amber-950 block mb-1">
                👑 Рост котика (8 ступеней), «Рост и облик», «Квесты» и «Награда»
              </b>
              • Котик растёт по 8 ступеням: от <b>Малыша</b> (слова из 3 букв) до <b>Котёнка, Подростка, Кота-путешественника, Взрослого кота, Учёного профессора, Великого Магистра</b> и легендарного <b>Космического Императора (30 000 XP)</b> с новой сложностью — связными фразами из 3 слов, усложнёнными примерами и спортивной зарядкой!<br />
              • Нажми кнопку <b>«Рост и облик»</b> <Shirt className="w-3.5 h-3.5 inline text-purple-600" /> под полоской опыта, чтобы посмотреть все ступени роста, сменить возраст котика (уже открытые ступени доступны сразу!) или сбросить прогресс.<br />
              • В разделе <b>«Квесты»</b> <Trophy className="w-3.5 h-3.5 inline text-purple-600" /> тебя ждут 6 ежедневных заданий и 32 долгих квеста (включая изучение 10 букв и всех 33 букв русского алфавита!).<br />
              • Кнопка <b>«Награда»</b> <Gift className="w-3.5 h-3.5 inline text-amber-600" /> показывает, сколько слов ребёнок напечатал за сегодня (счётчик сохраняется даже после обновления страницы!), позволяет задать <b>цель слов на сегодняшнюю тренировку</b> (например, <b>200 слов</b> — при её выполнении запускается салют и похвала: <i>«Молодец! Ты напечатал 200 слов! Можешь отдыхать!»</i>) и копит время отдыха для таймера!
            </div>
          </div>

          {/* Hotkeys */}
          <div className="pt-2 border-t border-slate-200">
            <h4 className="font-black text-slate-800 mb-2 flex items-center gap-1.5">
              <Keyboard className="w-4 h-4 text-indigo-600" />
              <span>Удобные горячие клавиши:</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <span className="bg-slate-100 p-2 rounded-xl font-mono text-slate-700">
                <b>Alt + 1</b>: Озвучить текущее слово (в питомце, марафоне, спринте) или последнее сообщение в чате
              </span>
              <span className="bg-slate-100 p-2 rounded-xl font-mono text-slate-700">
                <b>Alt + 2</b>: Озвучить фразу котика
              </span>
              <span className="bg-slate-100 p-2 rounded-xl font-mono text-slate-700">
                <b>Alt + 3</b>: Включить/выключить живой микрофон в режиме «Учёба» (или записать голос для слова в питомце)
              </span>
              <span className="bg-slate-100 p-2 rounded-xl font-mono text-slate-700">
                <b>Alt + 4</b>: Начать ввод текущего слова сначала
              </span>
              <span className="bg-slate-100 p-2 rounded-xl font-mono text-slate-700">
                <b>Alt + 5</b>: Открыть ввод своего слова («Своё»)
              </span>
              <span className="bg-slate-100 p-2 rounded-xl font-mono text-slate-700">
                <b>Enter</b>: Отправить сообщение в чате / подтвердить слово
              </span>
              <span className="bg-slate-100 p-2 rounded-xl font-mono text-slate-700">
                <b>Esc</b>: Быстрый сброс набранных букв
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full mt-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-2xl font-black text-xs sm:text-sm shadow-md transition active:scale-98 cursor-pointer"
        >
          Понятно, вперёд играть! 🐾
        </button>
      </div>
    </div>
  );
};
