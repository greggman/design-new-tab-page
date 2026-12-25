import {pick} from './utils.js';
// Made-up place names from around the world. Each language has one or more [beginnings, endings] pairs, chosen so that
// any beginning goes with any ending: where a language needs its words to agree, the endings are phrases that go with
// all of the beginnings. Endings are lists of words, joined on directly or after a space.

const words = s => s.split(' ');
const spaced = s => words(s).map(w => ` ${w}`);
const phrases = s => s.split(', ').map(w => ` ${w}`);

const LANGUAGES = {
  ar: [
    [
      words('باب ساحة جسر حديقة شارع سوق حي برج'),
      spaced(
        'النخيل السلام البحر الزهور القمر الياسمين الزيتون النهر النور الربيع الورد الميناء',
      ),
    ],
  ],
  bn: [
    [
      words('কমল সূর্য চাঁদ নীল আনন্দ শান্তি মতি সোনা ফুল রাজ শ্যাম'),
      words('নগর পুর গঞ্জ বাজার তলা ঘাট'),
    ],
  ],
  el: [
    [
      words('Πλατεία Οδός Πάρκο Γέφυρα Λόφος Πύλη Αγορά'),
      spaced(
        'Ελιάς Ηλίου Θάλασσας Ανέμων Λουλουδιών Ποιητών Ναυτικών Ειρήνης Μουσών Αστεριών Πηγών Κήπων',
      ),
    ],
  ],
  en: [
    [
      words(
        'Ash Oak Elm Mill Stone King Queen North South East West Fox Bell River Marsh Clay Gold Silver Wood Fair Hazel Lark Maple Raven Rose Swan Thorn White Winter',
      ),
      words(
        'field bridge gate ford brook wick ton bury dale mouth stead ham well side crest view haven cross',
      ),
    ],
    [
      words(
        'Ash Oak Mill King Queen North South Bell Harbor River Silver Glen Hazel Maple Rose Spring Swan Winter',
      ),
      spaced('Park Square Road Hill Street Quay Junction Green Gardens'),
    ],
  ],
  es: [
    [
      words('Plaza Puente Puerta Calle Parque Mercado Jardín Fuente'),
      phrases(
        'del Sol, de la Luna, del Río, de las Flores, del Olivo, de los Naranjos, del Molino, de la Paz, del Mar, de las Palmas, del Viento',
      ),
    ],
  ],
  he: [
    [
      words('כיכר גן שדרות גשר רחוב שער נווה'),
      spaced(
        'הזית הים הפרחים השלום הדקל הנחל הרימון הירח הגפן האורן הכוכבים השמש',
      ),
    ],
  ],
  hi: [
    [
      words('कमल सूर्य चंद्र नील आनंद शांति मोती सुंदर राज गुलाब अशोक फूल'),
      ['पुर', 'गंज', ...spaced('नगर बाग विहार घाट')],
    ],
  ],
  ja: [
    [
      words('桜 松 竹 梅 藤 白 青 緑 北 南 東 西 新 花 月 星'),
      words('川 山 橋 町 台 野 原 島 浜 谷 田 坂'),
    ],
    [words('桜 松 梅 藤 緑 花 月 星 光 希望'), ['ヶ丘']],
  ],
  ko: [
    [words('청 신 대 송 금 백 월 동 서 남 북'), words('산 천 곡 현 림')],
    [
      words('새솔 별빛 달빛 햇빛 꽃 은하 무지개 참새'),
      words('마을 공원 거리 다리'),
    ],
  ],
  ru: [
    [
      words('Ново Старо Верхне Нижне'),
      words(
        'садовая речная лесная озёрная полевая горная мостовая каменная береговая луговая',
      ),
    ],
    [
      words('Улица Площадь Парк Мост Бульвар Сад'),
      spaced('Мира Ветров Художников Поэтов Моряков Мастеров Звёзд Музыкантов'),
    ],
  ],
  sw: [
    [
      phrases(
        'Mtaa wa, Soko la, Daraja la, Bustani ya, Uwanja wa, Kituo cha',
      ).map(s => s.trim()),
      spaced(
        'Amani Bahari Maua Mwezi Nyota Simba Twiga Mitende Miembe Samaki Jua Mto Uhuru',
      ),
    ],
  ],
  ta: [
    [
      words('தாமரை மல்லிகை முல்லை ரோஜா அன்பு அமைதி நிலா குயில் மயில் கடல்'),
      spaced('நகர் மலை வயல் வீதி மேடு வாசல்'),
    ],
  ],
  th: [
    [
      words('บาง ท่า บ้าน คลอง สะพาน ตลาด หนอง ทุ่ง สวน'),
      words('บัว ทอง จันทร์ มะม่วง แก้ว ไผ่ หลวง ใหม่ น้ำใส ดอกไม้ ช้าง มะลิ'),
    ],
  ],
  tr: [
    [
      words('Yeni Ak Kara Gök Kızıl Yeşil Taş Çam Gül Altın'),
      words('köy tepe pınar kapı dere bahçe hisar ova'),
    ],
  ],
  vi: [
    [
      words('An Bình Tân Long Vĩnh Hòa Thanh Đông Tây'),
      spaced('Phú Mỹ Hưng Lộc Thạnh Khánh Sơn Giang Hải Xuân Thủy'),
    ],
  ],
  'zh-Hans': [
    [
      words('桃花 荷花 青松 白云 金沙 玉泉 竹林 梅花 明月 清水 柳树 石榴 凤凰'),
      words('路 桥 街 园 湖 山 湾 里 门'),
    ],
    [words('东 西 南 北'), words('门 桥 湖 街 山')],
  ],
  'zh-Hant': [
    [
      words('桃花 荷花 青松 白雲 金沙 玉泉 竹林 梅花 明月 清水 榕樹 鳳凰'),
      words('路 橋 街 園 湖 山 灣 角'),
    ],
    [words('東 西 南 北'), words('門 橋 湖 街 山')],
  ],
};

// A town somewhere: its language, as a value for the lang attribute, and a function that makes up a new name each time
// it is called, or gives null when it can't think of another.
export function placeNames(lang = pick(Object.keys(LANGUAGES))) {
  const used = new Set();
  const next = () => {
    for (let i = 0; i < 20; i++) {
      const [a, b] = pick(LANGUAGES[lang]);
      const s = pick(a) + pick(b);
      if (used.has(s)) continue;
      used.add(s);
      return s;
    }
    return null;
  };
  return {lang, next};
}
