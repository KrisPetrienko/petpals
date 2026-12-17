/* The demo world in Russian. The demo is written in English (lib/demoWorld.js, lib/demoUusimaa.js, lib/users.js,
   pages/dashboard/data.js); when the interface language is Russian at the moment the demo is built (resetDemo),
   the chat templates below are used and every stored text that is exactly one of the English ones is swapped. */

export const demoIsRu = () => {
  try { return String(localStorage.getItem('petpals:lang') || navigator.language || '').replace(/"/g, '').toLowerCase().startsWith('ru'); } catch (_) { return false; }
};

/* what people write — same shape as TXT in demoWorld.js */
export const TXT_RU = {
  offer: {
    walking: ['Здравствуйте! Я каждый день гуляю в вашем районе и с радостью возьму {pet} 🐾', 'Добрый день! С удовольствием погуляю с {pet} — шлейка или ошейник, как вам удобнее.', 'Здравствуйте, могу взять эти прогулки. После каждой пришлю фото и маршрут.'],
    sitting: ['Здравствуйте! Могу приходить к {pet} в это время — еда, вода, лоток и немного игры.', 'Добрый день! Есть опыт с пугливыми питомцами, могу дать лекарство.', 'Здравствуйте, с радостью присмотрю за {pet}, пока вас нет, фото после каждого визита.'],
    boarding: ['Здравствуйте! {pet} будет у меня как дома — огороженный двор и тихая комната.', 'Добрый день! На эти даты есть место для {pet}, фотоотчёт каждый день.', 'Здравствуйте, будем рады принять {pet}. Возьмите корм и любимую игрушку.'],
    grooming: ['Здравствуйте! Сделаем для {pet}. Шампунь для чувствительной кожи входит в цену.', 'Добрый день! У нас в салоне один питомец за раз, без клеток. Ждём!', 'Здравствуйте, записала {pet} — приходите, пожалуйста, на 5 минут раньше.'],
    training: ['Здравствуйте! Начнём с короткой оценки и плана для {pet}.', 'Добрый день! Работаю только на поощрении. Возьмите лакомства и обычный поводок.', 'Здравствуйте, с радостью помогу {pet} — сначала позанимаемся в тихом месте.'],
  },
  accept: ['Отлично, записываю! 🙏', 'Спасибо, до встречи!', 'Прекрасно, спасибо!', 'Записала — {pet} будет рад(а) 😊', 'Спасибо! Как попасть в дом — в моём профиле.'],
  after: {
    walking: ['Прогулка окончена! {pet} сегодня был(а) молодцом 🐕', 'Вернулись — 4,2 км, много нюхали. Воду налил(а).', '{pet} встретил(а) друга в парке, всё хорошо!'],
    sitting: ['Визит окончен: еда, свежая вода, лоток убран. {pet} вышел(ла) поиграть 🐱', 'Всё хорошо! {pet} всё съел(а).', 'Готово — лекарство дал(а) с едой, как договаривались.'],
    boarding: ['{pet} отлично устроился(ась) и спит на диване 😄', 'Утренняя прогулка была, завтрак съеден. Фото прикрепил(а)!', '{pet} прекрасно проводит у нас время.'],
    grooming: ['{pet} готов(а), можно забирать — пушистый и чистый ✨', 'Всё готово! Когти подстрижены, уши почищены.', 'Закончили — {pet} сегодня был(а) очень терпелив(а).'],
    training: ['Отличное занятие! Домашнее задание: 3 × 5 минут «ждать» у двери.', '{pet} сегодня здорово шёл(шла) на провисшем поводке.', 'Хороший прогресс — давайте лакомства поменьше и каждый день тренируйте подзыв.'],
  },
  review: {
    walking: ['Всегда вовремя, {pet} возвращается довольный и уставший.', 'Надёжный выгульщик, фото после каждой прогулки. Рекомендую!', 'Отлично ладит с {pet}, даже в дождь.', 'Хорошие прогулки, один раз опоздал(а), но предупредил(а).'],
    sitting: ['Прекрасно позаботился(ась) о {pet}, всё строго по чек-листу.', 'Спокойно и терпеливо с нашим пугливым {pet}. Фото после каждого визита!', 'Без проблем давал(а) лекарство. Спасибо!', 'Хорошие визиты, хотелось бы чуть дольше игры.'],
    boarding: ['У {pet} был свой маленький отпуск — забронируем снова!', 'Фото каждый день очень успокаивали. Спасибо!', 'Уютный дом, {pet} не хотел(а) уходить 😄', 'Хороший уход, со временем выезда было немного впритык.'],
    grooming: ['{pet} выглядит потрясающе и всё время был(а) спокоен(на).', 'Лучшая стрижка из всех, очень бережно с когтями.', 'Дружелюбный салон, честная цена, ещё и фото до/после.', 'Хороший результат, в следующий раз уши покороче.'],
    training: ['Прогресс виден уже после двух занятий!', 'Понятные объяснения и задания, которые работают.', 'Очень терпеливо с {pet}, рекомендую для реактивных собак.', 'Хороший кинолог, занятия иногда затягивались.'],
  },
  reply: ['Спасибо! Было приятно 🐾', 'Спасибо за тёплые слова — до встречи!', 'Спасибо, {pet} — звезда!'],
  ownerRev: ['Понятные инструкции, всё было готово. Одно удовольствие!', 'Приветливый владелец, оплатил вовремя. Рекомендую.', 'Отличная связь, {pet} — чудо.'],
  lessons: [
    ['Ходьба на поводке', 'Хорошая концентрация, в начале тянет меньше.', '3 × 5 минут ходьбы на провисшем поводке каждый день.'],
    ['Подзыв', 'В тихом месте подходит сразу, рядом с собаками пока медленно.', 'Подзыв в саду 5 раз в день, каждый раз большое лакомство.'],
    ['Ждать у двери', 'Ждал(а) 10 секунд при открытой двери — отличный прогресс.', '«Ждать» у двери перед каждой прогулкой.'],
    ['Место на коврике', 'Ложится на коврик, но через минуту встаёт.', 'Коврик, пока вы едите: начните с 2 минут, добавляйте по минуте в день.'],
  ],
};
export const askRu = (pet, care) => `Здравствуйте! Сможете взять ${pet} на эти даты? ${care || ''}`.trim();
export const clinicGenericRu = (city) => `Клиника для мелких животных в ${city}: прививки, осмотры, хирургия и стоматология. Анализы в тот же день.`;

/* stored texts: exact English → Russian */
export const STR_RU = {
  // checklist items
  'Food': 'Покормить', 'Food and fresh water': 'Еда и свежая вода', 'Medication — see notes': 'Лекарство — см. заметки', 'Clean the litter box': 'Убрать лоток',
  'Morning walk': 'Утренняя прогулка', 'Evening walk': 'Вечерняя прогулка', '20 min floor time': '20 минут погулять по полу', 'Photo to the owner': 'Фото владельцу',
  // owners' pets (users.js, data.js)
  'Healthy, allergic to chicken.': 'Здорова, аллергия на курицу.',
  'Dry food 250 g twice a day (no chicken). Pulls a bit at first — use the harness. Treats in the blue bag.': 'Сухой корм 250 г два раза в день (без курицы). Сначала тянет — надевайте шлейку. Лакомства в синей сумке.',
  'Key in the lockbox by the door, code 1987.': 'Ключ в сейфе у двери, код 1987.',
  '2 walks a day, 45 min each. Dry food 180 g morning & evening.': '2 прогулки в день по 45 минут. Сухой корм 180 г утром и вечером.',
  'Heart murmur — 1/4 Vetmedin at 9:00 with food.': 'Шумы в сердце — 1/4 Ветмедина в 9:00 с едой.',
  'No known allergies.': 'Аллергий нет.',
  'Wet food 2× a day (Royal Canin), litter cleaned daily, loves feather wand.': 'Влажный корм 2 раза в день (Royal Canin), лоток убирать каждый день, обожает дразнилку с пёрышками.',
  // providers' about texts
  'Cat sitter: feeding, litter, play and a photo report after every visit.': 'Ситтер для кошек: кормление, лоток, игры и фотоотчёт после каждого визита.',
  'Dog walker in Tikkurila. Front-clip harness, small groups, a photo and the route after every walk.': 'Выгул собак в Тиккуриле. Шлейка с передним креплением, маленькие группы, фото и маршрут после каждой прогулки.',
  'Six years with shy cats and senior dogs, can give medication. A quiet house with a garden for boarding guests.': 'Шесть лет с пугливыми кошками и пожилыми собаками, могу давать лекарства. Тихий дом с садом для гостей на передержке.',
  '6 years of experience with dogs and cats, former vet clinic assistant. Can give medication. Big fenced garden for boarding guests.': '6 лет опыта с собаками и кошками, бывший ассистент ветклиники. Могу давать лекарства. Большой огороженный сад для гостей на передержке.',
  'A small, calm salon in Tikkurila: one groomer, one pet at a time, no cages. Nervous dogs get extra time and treats; every visit ends with before / after photos.': 'Маленький спокойный салон в Тиккуриле: один грумер, один питомец за раз, без клеток. Нервным собакам — больше времени и лакомств; после каждого визита фото до / после.',
  // demoWorld literals
  '3 × 5 min loose-leash practice daily.': '3 × 5 минут ходьбы на провисшем поводке каждый день.',
  'Good focus, less pulling at the start.': 'Хорошая концентрация, в начале тянет меньше.',
  'Hello! I have 6 years with shy cats and can give Vetmedin — I worked at a vet clinic. Quiet room ready.': 'Здравствуйте! 6 лет работаю с пугливыми кошками и могу давать Ветмедин — работала в ветклинике. Тихая комната готова.',
  'Hi! Cat hotel at home with a separate quiet room. Daily photos.': 'Здравствуйте! Кошачья гостиница дома, отдельная тихая комната. Фото каждый день.',
  'Leash walking': 'Ходьба на поводке', 'Loose-leash walking, calm around other dogs.': 'Ходьба на провисшем поводке, спокойствие рядом с другими собаками.',
  'Mochi is shy — give her a few minutes. ¼ Vetmedin in the wet food at 18:00. Door code 4521#.': 'Mochi стесняется — дайте ей пару минут. ¼ Ветмедина во влажный корм в 18:00. Код двери 4521#.',
  'Please be gentle with the paws.': 'Пожалуйста, аккуратнее с лапами.',
  'Pulls on the leash, gets excited around other dogs.': 'Тянет поводок, возбуждается рядом с другими собаками.',
  'Shy — give time to settle': 'Стеснительная — дайте время освоиться',
  'Simba hides on day one — that is normal. Half a pill of Prednisolone at 20:00 in wet food.': 'В первый день Simba прячется — это нормально. Половина таблетки Преднизолона в 20:00 во влажный корм.',
  'Weekend trip. Mochi needs ¼ Vetmedin at 9:00 with food and a quiet room.': 'Уезжаем на выходные. Mochi нужна ¼ Ветмедина в 9:00 с едой и тихая комната.',
  'General practice · 10 years': 'Общая практика · 10 лет',
  // vet
  'Limping on the back left leg since last night, doesn’t let me touch it. Eats normally.': 'Со вчерашнего вечера хромает на заднюю левую лапу, не даёт трогать. Ест нормально.',
  'Scratches the ears and shakes the head since Sunday.': 'С воскресенья чешет уши и трясёт головой.',
  'Yearly vaccination and a check-up.': 'Ежегодная прививка и осмотр.',
  'Vomited twice this morning, a bit tired.': 'Утром дважды вырвало, немного вялый.',
  'Red itchy patches on the belly.': 'Красные зудящие пятна на животе.',
  'Cut a paw on glass during the walk, bleeding a little.': 'На прогулке порезал лапу о стекло, немного кровит.',
  'Drinks a lot more than usual lately.': 'В последнее время пьёт намного больше обычного.',
  'Yearly vaccination.': 'Ежегодная прививка.',
  'Sneezes a lot since Friday, eats less.': 'С пятницы много чихает, ест меньше.',
  'Dental check — bad breath.': 'Проверка зубов — неприятный запах изо рта.',
  'Not eating his pellets, only hay.': 'Не ест гранулы, только сено.',
  'Yearly check-up.': 'Ежегодный осмотр.',
  'Examination': 'Осмотр', 'X-ray': 'Рентген', 'Blood test': 'Анализ крови', 'Ultrasound': 'УЗИ', 'Painkiller': 'Обезболивающее', 'Vaccination': 'Прививка',
  'Wound care': 'Обработка раны', 'Bandage': 'Повязка', 'Ear cytology': 'Цитология уха', 'Skin scraping': 'Соскоб кожи', 'Urine test': 'Анализ мочи',
  'Dental cleaning': 'Чистка зубов', 'Teeth check': 'Проверка зубов',
  'Mild sprain. Rest for 7 days, short leash walks only, painkiller with food for 3 days.': 'Лёгкое растяжение. Покой 7 дней, только короткие прогулки на поводке, обезболивающее с едой 3 дня.',
  'Ear infection — drops twice a day for 10 days, check-up after that.': 'Отит — капли два раза в день 10 дней, потом контрольный осмотр.',
  'Vaccinated, healthy. Next booster in a year.': 'Привит, здоров. Следующая прививка через год.',
  'Mild gastritis. Light diet for 3 days, plenty of water.': 'Лёгкий гастрит. Щадящая диета 3 дня, много воды.',
  'Allergic dermatitis — hypoallergenic food and the cream twice a day.': 'Аллергический дерматит — гипоаллергенный корм и крем два раза в день.',
  'Wound cleaned and bandaged. Change the bandage in 2 days.': 'Рана обработана, наложена повязка. Сменить повязку через 2 дня.',
  'Family clinic for dogs, cats and small pets in Tikkurila. X-ray and lab on site — blood test results the same day.': 'Семейная клиника для собак, кошек и мелких животных в Тиккуриле. Рентген и лаборатория на месте — анализ крови в тот же день.',
  'Surgery, orthopaedics · 12 years': 'Хирургия, ортопедия · 12 лет', 'Internal medicine, cats · 8 years': 'Терапия, кошки · 8 лет',
  // Uusimaa accounts (demoUusimaa.js)
  '200 g of hypoallergenic dry food morning and evening. Brings his own bed.': '200 г гипоаллергенного сухого корма утром и вечером. Приезжает со своей лежанкой.',
  'Back door is open in the daytime.': 'Днём задняя дверь открыта.',
  'Big & energetic dogs welcome — running walks on request.': 'Большие и энергичные собаки — добро пожаловать, пробежки по запросу.',
  'Border collie — needs a long walk and brain games every day. 170 g dry food twice a day.': 'Бордер-колли — каждый день нужна долгая прогулка и игры для ума. 170 г сухого корма два раза в день.',
  'Breathing gets heavy in heat — short walks on warm days. Food allergy: fish only.': 'В жару тяжело дышит — в тёплые дни короткие прогулки. Пищевая аллергия: только рыба.',
  'Calm salon in Espoo centre, one dog at a time. First visits for puppies are free of charge.': 'Спокойный салон в центре Эспоо, одна собака за раз. Первый визит щенков бесплатно.',
  'Cardiac diet food twice a day, small portions.': 'Кардиологический корм два раза в день, маленькими порциями.',
  'Cat & small-pet hotel at home — separate quiet room.': 'Гостиница для кошек и мелких животных дома — отдельная тихая комната.',
  'Cats, rabbits and other small pets. Very calm home visits.': 'Кошки, кролики и другие мелкие питомцы. Очень спокойные визиты на дом.',
  'Country house with a fenced yard. Max 2 guests at a time.': 'Загородный дом с огороженным двором. Не больше 2 гостей одновременно.',
  'Curly coat, no shedding. Dry food 140 g twice a day.': 'Кудрявая шерсть, не линяет. Сухой корм 140 г два раза в день.',
  'Daily walks in Töölö and Central Park, small groups only.': 'Ежедневные прогулки в Тёёлё и Центральном парке, только маленькие группы.',
  'Dog boarding in Klaukkala, forest next door, own dog is friendly.': 'Передержка собак в Клауккале, рядом лес, своя собака дружелюбная.',
  'Dog spa in Itäkeskus: two grooming tables, hand-scissoring and breed cuts. Book early for the weekend.': 'Собачий спа в Итякескусе: два стола, ручная стрижка ножницами и породные стрижки. На выходные записывайтесь заранее.',
  'Domestic shorthair': 'Домашняя короткошёрстная', 'Mixed breed': 'Метис',
  'Door code 1010, 4th floor, lift.': 'Код двери 1010, 4-й этаж, есть лифт.', 'Door code 2020, 2nd floor.': 'Код двери 2020, 2-й этаж.',
  'Door code 3030.': 'Код двери 3030.', 'Door code 4040.': 'Код двери 4040.', 'Door code 5151.': 'Код двери 5151.',
  'Door code 6060, 5th floor.': 'Код двери 6060, 5-й этаж.', 'Door code 7788#.': 'Код двери 7788#.',
  'Dry food 120 g twice a day — always hungry, please no extra treats.': 'Сухой корм 120 г два раза в день — всегда голодный, пожалуйста, без лишних лакомств.',
  'Dry food 120 g twice a day. Barks at the doorbell, calms down quickly.': 'Сухой корм 120 г два раза в день. Лает на звонок, быстро успокаивается.',
  'Dry food 150 g in the morning and evening. Loves carrots as a treat.': 'Сухой корм 150 г утром и вечером. Обожает морковку как лакомство.',
  'Dry food 220 g twice a day. Ball-crazy, bring the ball on walks.': 'Сухой корм 220 г два раза в день. Помешан на мячике — берите его на прогулку.',
  'Dry food 250 g twice a day, the supplement with breakfast.': 'Сухой корм 250 г два раза в день, добавка — с завтраком.',
  'Dry food 250 g twice a day. Sheds a lot in spring — brush daily.': 'Сухой корм 250 г два раза в день. Весной сильно линяет — вычёсывать каждый день.',
  'Dry food 300 g twice a day, after walks. Fresh water after every walk.': 'Сухой корм 300 г два раза в день, после прогулок. Свежая вода после каждой прогулки.',
  'Dry food 350 g twice a day. Pulls at the start of a walk — use the harness.': 'Сухой корм 350 г два раза в день. В начале прогулки тянет — надевайте шлейку.',
  'Dry food 70 g twice a day. Escapes artist — keep the gate closed.': 'Сухой корм 70 г два раза в день. Мастер побегов — держите калитку закрытой.',
  'Dry food 80 g twice a day. Coat needs brushing every other day.': 'Сухой корм 80 г два раза в день. Шерсть вычёсывать через день.',
  'Ears and paws trim, she is a bit anxious with the dryer.': 'Подстричь уши и лапы, немного боится фена.',
  'Farm house, lots of space. Experience with senior pets.': 'Фермерский дом, много места. Есть опыт с пожилыми питомцами.',
  'Feed the budgie and change the water every morning. Price negotiable.': 'Кормить попугайчика и менять воду каждое утро. Цена договорная.',
  'Fish-based dry food 90 g twice a day.': 'Сухой корм на основе рыбы, 90 г два раза в день.',
  'Grooming in Hyvinkää centre. Senior dogs get breaks and a soft table.': 'Груминг в центре Хювинкяя. Пожилым собакам — перерывы и мягкий стол.',
  'Half a pouch of wet food in the morning, dry food always available. Fresh water every day.': 'Полпакетика влажного корма утром, сухой корм всегда в доступе. Свежая вода каждый день.',
  'Half a tablet of Prednisolone at 20:00 in wet food (skin).': 'Половина таблетки Преднизолона в 20:00 во влажный корм (кожа).',
  'Hides under the bed on the first day — that is normal. Wet food at 8 and 20, dry food always out.': 'В первый день прячется под кроватью — это нормально. Влажный корм в 8 и 20, сухой всегда в миске.',
  'Holiday in Spain — one visit a day for two cats: food, water, litter, some cuddles.': 'Отпуск в Испании — один визит в день к двум кошкам: еда, вода, лоток, немного ласки.',
  'House with a gate — the latch is on the inside.': 'Дом с калиткой — защёлка изнутри.',
  'Hypoallergenic dry food 70 g twice a day.': 'Гипоаллергенный сухой корм 70 г два раза в день.',
  'Joint supplement — 1 tablet with breakfast. Walks slowly, no stairs if possible.': 'Добавка для суставов — 1 таблетка с завтраком. Ходит медленно, по возможности без лестниц.',
  'Junior dry food three times a day. Eats very fast — use the slow-feeder bowl.': 'Сухой корм для юниоров три раза в день. Ест очень быстро — используйте миску-кормушку.',
  'Key under the flower pot on the left.': 'Ключ под цветочным горшком слева.',
  'Keys at the café downstairs.': 'Ключи в кафе на первом этаже.',
  'Keys at the concierge, ask for Koski.': 'Ключи у консьержа, спросите Коски.',
  'Keys in the lockbox at the door, code 2468.': 'Ключи в сейфе у двери, код 2468.',
  'Keys with the neighbour in B 4 (Mrs Aho).': 'Ключи у соседки в B 4 (г-жа Ахо).',
  'Lake Tuusula shore walks. Also feed cats while you are away.': 'Прогулки по берегу озера Туусула. Могу и кормить кошек, пока вас нет.',
  'Lakeside house in Nummela. Pick-up from Helsinki possible.': 'Дом у озера в Нуммеле. Можно забрать из Хельсинки.',
  'Limps a little after long runs — no jumping, short breaks on walks.': 'После долгого бега немного хромает — без прыжков, короткие паузы на прогулках.',
  'Lockbox by the door, code 1987.': 'Сейф у двери, код 1987.',
  'Long back — no jumping off the sofa, carry him down the stairs.': 'Длинная спина — не прыгать с дивана, по лестнице носить на руках.',
  'Long weekend — Vilma is calm, ok with cats, needs her joint supplement.': 'Длинные выходные — Vilma спокойная, ладит с кошками, нужна добавка для суставов.',
  'Mild heart murmur — half a tablet of Vetmedin at 8:00 with food. Gets nervous with loud noises (dryer).': 'Небольшие шумы в сердце — половина таблетки Ветмедина в 8:00 с едой. Нервничает от громких звуков (фен).',
  'Mixed wet and dry food. Eyes cleaned every morning with a wet pad.': 'Влажный и сухой корм вперемешку. Каждое утро протирать глаза влажным диском.',
  'Needs 20 minutes of floor time every day; keep cables out of reach.': 'Каждый день 20 минут гулять по полу; провода убрать.',
  'Old-town Porvoo, big garden. Daily photo reports.': 'Старый Порвоо, большой сад. Фотоотчёт каждый день.',
  'One pouch of wet food morning and evening. Loves the laser toy.': 'Пакетик влажного корма утром и вечером. Обожает лазерную указку.',
  'One week boarding over the holiday. Toffee snores and loves the sofa.': 'Неделя передержки на праздники. Toffee храпит и обожает диван.',
  'Pet sitter in Kallio. Home visits, feeding, play and medication.': 'Ситтер в Каллио. Визиты на дом, кормление, игры и лекарства.',
  'Premium salon in Kauniainen: show preparation, hand-stripping, natural products.': 'Премиум-салон в Кауниайнене: подготовка к выставкам, тримминг, натуральная косметика.',
  'Pulls on the leash and barks at bikes. Looking for private sessions.': 'Тянет поводок и лает на велосипеды. Ищем индивидуальные занятия.',
  'Puppy basics: sit, stay, recall. Group or private both fine.': 'Основы для щенка: сидеть, ждать, подзыв. Можно в группе или индивидуально.',
  'Puppy food three times a day. Chews shoes — keep them out of reach.': 'Корм для щенков три раза в день. Грызёт обувь — уберите её.',
  'Quick 30-minute walks around Myyrmäki, evenings and weekends.': 'Быстрые 30-минутные прогулки по Мюрмяки, вечером и в выходные.',
  'Rabbit care: fresh hay, greens, water and 20 minutes of floor time daily.': 'Уход за кроликом: свежее сено, зелень, вода и 20 минут на полу каждый день.',
  'Renal wet food in three small meals a day; keep the water fountain on.': 'Почечный влажный корм три раза в день маленькими порциями; поилка-фонтан должна работать.',
  'Retired teacher with lots of time for your pets.': 'Учительница на пенсии, много времени для ваших питомцев.',
  'Ring twice, Hilla barks once and then hides.': 'Звоните два раза — Hilla гавкнет и спрячется.',
  'Seed mix every morning, a slice of apple or cucumber every other day. Change the water daily.': 'Зерновая смесь каждое утро, через день — кусочек яблока или огурца. Воду менять каждый день.',
  'Senior cat on a kidney diet — check that he drinks enough.': 'Пожилой кот на почечной диете — следите, чтобы пил достаточно.',
  'Sensitive stomach — only his own food, no human food.': 'Чувствительный желудок — только свой корм, никакой еды со стола.',
  'Shares the dry food bowl with Muru. Hides from strangers at first — give her time.': 'Ест сухой корм из одной миски с Muru. Сначала прячется от чужих — дайте ей время.',
  'Short lunch walk — no stairs jumping, carry him down.': 'Короткая прогулка в обед — не прыгать по лестнице, спускать на руках.',
  'Skin allergy (red patches on the belly) — no chicken. Snores, avoid heat.': 'Кожная аллергия (красные пятна на животе) — без курицы. Храпит, избегать жары.',
  'Skin allergy to chicken — no chicken treats. Snores; avoid heat and long walks on warm days.': 'Кожная аллергия на курицу — никаких лакомств с курицей. Храпит; в тёплые дни избегать жары и долгих прогулок.',
  'Small salon in Hakunila — washes, de-shedding and quick trims at fair prices.': 'Небольшой салон в Хакуниле — мытьё, вычёсывание линьки и быстрые стрижки по честным ценам.',
  'Student of veterinary nursing, loves all animals.': 'Учусь на ветеринарную медсестру, люблю всех животных.',
  'Summer cut please, short on the body, teddy face.': 'Летнюю стрижку, пожалуйста: коротко по телу, мордочка «тедди».',
  'Tapiola & Otaniemi. Long forest walks, GPS route after every walk.': 'Тапиола и Отаниеми. Долгие прогулки по лесу, GPS-маршрут после каждой.',
  'Unlimited hay, a handful of greens morning and evening, 1 tbsp of pellets.': 'Сено без ограничений, горсть зелени утром и вечером, 1 ст. л. гранул.',
  'Urinary diet only — no other food.': 'Только урологическая диета — никакой другой еды.',
  'Urinary dry food in three small meals.': 'Урологический сухой корм, три маленьких порции.',
  'Weekend trip to Turku. Ronja is friendly with other dogs, eats twice a day.': 'Поездка в Турку на выходные. Ronja дружелюбна с другими собаками, ест два раза в день.',
  'Wet food at 7 and 19. Talks a lot when alone — some play time please.': 'Влажный корм в 7 и 19. Одна много «разговаривает» — поиграйте с ней, пожалуйста.',
  'Dry food 110 g twice a day.': 'Сухой корм 110 г два раза в день.',
  'Door code 4521#, keys with the concierge': 'Код двери 4521#, ключи у консьержа',
  'Hi Jake! Could you walk Luna three evenings next week? Harness is by the door 🙏': 'Привет, Jake! Сможешь погулять с Luna три вечера на следующей неделе? Шлейка у двери 🙏',
  'Pepper snores a little 😄 I will bring his bed and food. 200 g dry food morning and evening, no chicken.': 'Pepper немного храпит 😄 Привезу его лежанку и корм. 200 г сухого корма утром и вечером, без курицы.',
  'Hi Anna! Mochi already knows me from the home visits — happy to host her 🐱': 'Здравствуйте, Anna! Mochi уже знает меня по визитам — с радостью приму её 🐱',
};

const LANG_RU = { English: 'английский', Finnish: 'финский', Swedish: 'шведский', German: 'немецкий', Spanish: 'испанский', Russian: 'русский', Estonian: 'эстонский', French: 'французский', Korean: 'корейский', Chinese: 'китайский', Arabic: 'арабский' };
const LANG_ALT = Object.keys(LANG_RU).join('|');
const LANGS_RE = new RegExp('^(' + LANG_ALT + ')(, (' + LANG_ALT + '))*$');

/** Swap every stored English demo text for its Russian one (all PetPals keys but language / currency) */
export function russifyStored() {
  const swap = (v) => {
    if (typeof v === 'string') return STR_RU[v] ?? (LANGS_RE.test(v) ? v.split(', ').map((x) => LANG_RU[x]).join(', ') : v);
    if (Array.isArray(v)) return v.map(swap);
    if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = swap(v[k]); return o; }
    return v;
  };
  Object.keys(localStorage).filter((k) => k.startsWith('petpals:') && !['petpals:lang', 'petpals:currency', 'petpals:cur', 'petpals:rates'].includes(k)).forEach((k) => {
    const raw = localStorage.getItem(k);
    if (!raw || !/[A-Za-z]{3}[ ,]/.test(raw)) return;
    try { const s = JSON.stringify(swap(JSON.parse(raw))); if (s !== raw) localStorage.setItem(k, s); } catch (_) { /* not JSON */ }
  });
}
