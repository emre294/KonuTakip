import AsyncStorage from "@react-native-async-storage/async-storage";

interface Quote {
  text: string;
  author: string;
  work: string;
  source: string;
}

const quotes: Quote[] = [
  { text: "Öğrenmek ve zamanı geldiğinde öğrendiğini uygulamak ne güzel.", author: "Konfüçyüs", work: "Konuşmalar 1.1", source: "https://confucius-analects.org/en/books/01/" },
  { text: "Büyük hiçbir şey bir anda ortaya çıkmaz. Üzüm ya da incir bile öyle yetişmez.", author: "Epiktetos", work: "Söylevler 1.15", source: "https://beta.perseus.tufts.edu/urn%3Acts%3AgreekLit%3Atlg0557.tlg001.perseus-eng4%3A1/" },
  { text: "En küçük şey yolunda gitse bile bununla yetin. Böyle bir sonucu küçümseme.", author: "Marcus Aurelius", work: "Kendime Düşünceler 9.29", source: "https://www.gutenberg.org/files/15877/15877-h/15877-h.htm" },
  { text: "Okumak insanı doldurur, tartışmak hazırcevap kılar, yazmak ise kesinliğe alıştırır.", author: "Francis Bacon", work: "Öğrenim Üzerine", source: "https://www.gutenberg.org/cache/epub/56463/pg56463-images.html" },
  { text: "Çalışkanlık, iyi talihin anasıdır.", author: "Benjamin Franklin", work: "The Way to Wealth", source: "https://en.wikisource.org/wiki/Page:Way_to_wealth,_or,_Poor_Richard%27s_maxims_improved.pdf/1" },
  { text: "Havada şatolar kurduysan emeğin boşa gitmiş sayılmaz. Şimdi onların altına temel at.", author: "Henry David Thoreau", work: "Walden", source: "https://www.gutenberg.org/cache/epub/205/pg205-images.html" },
];

const storageKey = "konutakip_quote_rotation_v1";
let remaining: number[] = [];
let last: number | undefined;
let loaded = false;
let pending = Promise.resolve();

export function nextQuote(): Promise<Quote> {
  const selection = pending.then(async () => {
    if (!loaded) {
      loaded = true;
      try {
        const state = JSON.parse(await AsyncStorage.getItem(storageKey) ?? "{}");
        const isIndex = (value: unknown): value is number =>
          typeof value === "number" && Number.isInteger(value) && value >= 0 && value < quotes.length;
        last = isIndex(state?.last) ? state.last : undefined;
        if (Array.isArray(state?.remaining)) {
          remaining = [...new Set<number>(state.remaining.filter(isIndex))].filter((index) => index !== last);
        }
      } catch {
        // Start a fresh rotation when saved data is unavailable.
      }
    }
    if (remaining.length === 0) {
      remaining = quotes.map((_, index) => index);
      for (let index = remaining.length - 1; index > 0; index--) {
        const swap = Math.floor(Math.random() * (index + 1));
        [remaining[index], remaining[swap]] = [remaining[swap], remaining[index]];
      }
      if (remaining[0] === last) [remaining[0], remaining[1]] = [remaining[1], remaining[0]];
    }
    const index = remaining.shift()!;
    last = index;
    await AsyncStorage.setItem(storageKey, JSON.stringify({ remaining, last })).catch(() => {});
    return quotes[index];
  });
  pending = selection.then(() => undefined, () => undefined);
  return selection;
}
