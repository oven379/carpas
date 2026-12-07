/**
 * Дополнение к `@al-bani/car-brands` для российского рынка.
 * Пакет собран по данным mobile.de: в нём нет китайских и отечественных марок
 * и моделей, которые продавались только в России и СНГ.
 *
 * Ключ — марка в том написании, в котором она будет в списке и сохранится в авто.
 * Если марка уже есть в пакете, модели отсюда добавляются к моделям из пакета.
 * Новые марки и модели добавляйте сюда; список сортируется при выводе.
 */
export const RU_CAR_CATALOG = {
  // —— Китайские марки ——
  Avatr: ['07', '11', '12'],
  Aito: ['M5', 'M7', 'M9'],
  Belgee: ['S50', 'X50', 'X70'],
  BYD: ['Atto 3', 'Dolphin', 'Han', 'Qin Plus', 'Seagull', 'Seal', 'Song L', 'Song Plus', 'Song Pro', 'Tang', 'Yuan Plus'],
  Changan: [
    'Alsvin', 'CS35', 'CS35 Plus', 'CS55', 'CS55 Plus', 'CS75', 'CS75 Plus', 'CS85', 'CS95', 'Eado', 'Hunter Plus',
    'Lamore', 'UNI-K', 'UNI-S', 'UNI-T', 'UNI-V', 'X5 Plus',
  ],
  Chery: [
    'Amulet', 'Arrizo 5', 'Arrizo 7', 'Arrizo 8', 'Bonus', 'CrossEastar', 'Fora', 'Indis', 'Kimo', 'M11', 'QQ',
    'Tiggo 2', 'Tiggo 2 Pro', 'Tiggo 3', 'Tiggo 4', 'Tiggo 4 Pro', 'Tiggo 5', 'Tiggo 7', 'Tiggo 7 Pro',
    'Tiggo 7 Pro Max', 'Tiggo 8', 'Tiggo 8 Pro', 'Tiggo 8 Pro Max', 'Tiggo 9', 'Very',
  ],
  Dongfeng: ['580', 'AX7', 'H30 Cross', 'Shine', 'Shine Max'],
  Exeed: ['Exlantix ES', 'Exlantix ET', 'LX', 'RX', 'TXL', 'VX'],
  FAW: ['Besturn B50', 'Besturn X80', 'Bestune B70', 'Bestune T77', 'Bestune T99', 'Oley', 'V5'],
  GAC: ['Emkoo', 'Empow', 'GN8', 'GS3', 'GS8', 'M8'],
  Geely: [
    'Atlas', 'Atlas Pro', 'Cityray', 'Coolray', 'Emgrand', 'Emgrand EC7', 'Emgrand X7', 'GC6', 'MK', 'Monjaro',
    'Okavango', 'Otaka', 'Preface', 'Starray', 'Tugella',
  ],
  'Great Wall': ['Deer', 'Hover', 'Hover H3', 'Hover H5', 'Poer', 'Safe', 'Wingle', 'Wingle 7'],
  Haval: ['Dargo', 'Dargo X', 'F7', 'F7x', 'H2', 'H3', 'H5', 'H6', 'H7', 'H9', 'Jolion', 'M6'],
  Hongqi: ['E-HS9', 'H5', 'H9', 'HQ9', 'HS5', 'HS7'],
  JAC: ['J7', 'JS4', 'JS6', 'S3', 'S5', 'S7', 'T6', 'T8'],
  Jaecoo: ['J7', 'J8'],
  Jetour: ['Dashing', 'T2', 'X70', 'X70 Plus', 'X90 Plus'],
  Jetta: ['VA3', 'VS5', 'VS7'],
  Kaiyi: ['E5', 'X3', 'X3 Pro', 'X7 Kunlun'],
  Lifan: ['Breez', 'Cebrium', 'Murman', 'Myway', 'Smily', 'Solano', 'X50', 'X60', 'X70'],
  Livan: ['S6 Pro', 'X3 Pro', 'X6 Pro'],
  LiXiang: ['L6', 'L7', 'L8', 'L9', 'Mega', 'One'],
  Nio: ['EC6', 'ES6', 'ES8', 'ET5', 'ET7'],
  Omoda: ['C5', 'E5', 'S5'],
  Tank: ['300', '400', '500', '700'],
  Voyah: ['Courage', 'Dream', 'Free', 'Passion'],
  Xpeng: ['G3', 'G6', 'G9', 'P5', 'P7'],
  Zeekr: ['001', '007', '009', '7X', 'X'],

  // —— Отечественные и марки СНГ ——
  Evolute: ['i-Joy', 'i-Pro', 'i-Sky', 'i-Space'],
  'ГАЗ': [
    'Валдай', 'Волга 24', 'Волга 3110', 'Волга 31105', 'Волга Siber', 'ГАЗель', 'ГАЗель Next', 'ГАЗель NN', 'ГАЗон Next',
    'Соболь', 'Соболь NN',
  ],
  'Москвич': ['3', '3e', '6', '2140', '2141', '412'],
  Ravon: ['Gentra', 'Matiz', 'Nexia R3', 'R2', 'R4'],
  Solaris: ['HC', 'HS', 'KRS', 'KRX'],
  Tenet: ['T4', 'T7', 'T8'],
  'УАЗ': ['469', 'Буханка', 'Карго', 'Пикап', 'Профи', 'Hunter', 'Patriot'],
  ZAZ: ['968', 'Chance', 'Forza', 'Sens', 'Vida'],

  // —— Прочие марки, которых нет в пакете ——
  Datsun: ['mi-DO', 'on-DO'],
  Genesis: ['G70', 'G80', 'G90', 'GV60', 'GV70', 'GV80'],

  // —— Модели для российского рынка у марок из пакета ——
  Chevrolet: ['Cobalt', 'Lanos', 'Nexia', 'Tracker'],
  Hyundai: ['Creta', 'Palisade', 'Solaris'],
  Kia: ['K5', 'K900', 'Mohave', 'Quoris', 'Rio X', 'Rio X-Line', 'Seltos'],
  Lada: [
    '2101', '2104', '2105', '2106', '2108', '2109', '21099', '2113', '2114', '2115', '4x4', 'Granta Cross', 'Iskra',
    'Largus', 'Niva Legend', 'Niva Travel', 'Vesta Cross', 'XRAY Cross',
  ],
  Nissan: ['Almera Classic', 'Teana'],
  Renault: ['Dokker', 'Duster', 'Kaptur', 'Logan', 'Sandero', 'Sandero Stepway', 'Symbol'],
  Toyota: ['Corolla Cross', 'Harrier', 'Land Cruiser Prado', 'Mark II', 'Venza'],
  Volkswagen: ['Taos', 'Teramont'],
}

/**
 * Марки, у которых список из пакета заменяется целиком.
 * mobile.de называет модели BMW по моторным индексам (320, 520 Gran Turismo),
 * а Mercedes-Benz — по модификациям (C 180, E 220 d). В России модель — это серия
 * или класс, как на auto.ru и drom; двигатель относится к модификации.
 */
export const RU_MODEL_OVERRIDES = {
  BMW: [
    '1 серии', '2 серии', '2 серии Active Tourer', '2 серии Gran Coupe', '2 серии Gran Tourer', '3 серии',
    '3 серии GT', '4 серии', '4 серии Gran Coupe', '5 серии', '5 серии GT', '6 серии', '6 серии GT', '7 серии',
    '8 серии', 'i3', 'i4', 'i5', 'i7', 'i8', 'iX', 'iX1', 'iX2', 'iX3', 'M2', 'M3', 'M4', 'M5', 'M6', 'M8', 'X1',
    'X2', 'X3', 'X3 M', 'X4', 'X4 M', 'X5', 'X5 M', 'X6', 'X6 M', 'X7', 'XM', 'Z3', 'Z4',
  ],
  'Mercedes-Benz': [
    '190 (W201)', 'A-Класс', 'AMG GT', 'B-Класс', 'C-Класс', 'Citan', 'CL-Класс', 'CLA', 'CLK-Класс', 'CLS',
    'E-Класс', 'EQA', 'EQB', 'EQC', 'EQE', 'EQE SUV', 'EQS', 'EQS SUV', 'EQV', 'G-Класс', 'GL-Класс', 'GLA', 'GLB',
    'GLC', 'GLC Coupe', 'GLE', 'GLE Coupe', 'GLK-Класс', 'GLS', 'M-Класс', 'R-Класс', 'S-Класс', 'SL-Класс', 'SLC',
    'SLK-Класс', 'SLS AMG', 'Sprinter', 'V-Класс', 'Viano', 'Vito', 'W123', 'W124', 'X-Класс',
  ],
}
