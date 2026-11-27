import { randomInt } from "node:crypto";

export function wantsOnlyAnswer(text: string): boolean {
  return /(?:sadece|yalnızca) (?:doğru )?(?:cevap|cevabı|sonuç|sonucu|şık|şıkkı)(?:$|[\s.!?])|açıklama (?:yapma|verme)/iu.test(text);
}

const linearQuestion = /(?:^|[:\n]\s*)([+\-−]?\s*\d{0,5})\s*x\s*([+\-−])\s*(\d{1,5})\s*=\s*([+\-−]?\d{1,5})\s*(?:ise\s+)?x\s+kaçtır\s*\??\s*(.*)$/isu;

function greatestCommonDivisor(left: number, right: number): number {
  while (right !== 0) [left, right] = [right, left % right];
  return left;
}

export function solveSimpleLinearQuestion(question: string): string | null {
  const normalized = question.replace(/−/g, "-").trim();
  if ((normalized.match(/=/g) ?? []).length !== 1 || /ipucu|çözmeden|üret/iu.test(normalized)) return null;
  const match = linearQuestion.exec(normalized);
  if (!match) return null;

  const coefficientText = match[1].replace(/\s/g, "");
  const coefficient = coefficientText === "-" ? -1 :
    coefficientText === "" || coefficientText === "+" ? 1 : Number(coefficientText);
  if (coefficient === 0) return null;

  const constant = Number(match[2] + match[3]);
  const right = Number(match[4]);
  const difference = right - constant;
  const divisor = greatestCommonDivisor(Math.abs(difference), Math.abs(coefficient));
  const numerator = (difference * Math.sign(coefficient)) / divisor;
  const denominator = Math.abs(coefficient) / divisor;
  const value = denominator === 1 ? String(numerator) : `${numerator}/${denominator}`;

  const choicePattern = /([A-E])\)\s*([+-]?\d{1,8})(?![\d/]|[,.]\d)/giu;
  const choices = [...match[5].matchAll(choicePattern)];
  if (match[5].replace(choicePattern, "").replace(/[\s.,;]/gu, "")) return null;
  const matchingChoices = choices.filter((choice) => denominator === 1 && numerator === Number(choice[2]));
  const option = matchingChoices.length === 1 ? `**Doğru cevap: ${matchingChoices[0][1].toUpperCase()}) ${value}**` : "";
  const correction = constant < 0 ? `Her iki tarafa ${-constant} ekle` : `Her iki taraftan ${constant} çıkar`;

  if (wantsOnlyAnswer(normalized)) {
    return option || `x = ${value}`;
  }

  return [
    "## Çözüm",
    `1. ${correction}: ${coefficient}x = ${difference}.`,
    `2. Her iki tarafı ${coefficient} sayısına böl: x = ${value}.`,
    `**Kontrol:** ${coefficient} × (${value}) ${constant < 0 ? "−" : "+"} ${Math.abs(constant)} = ${right}.`,
    option,
  ].filter(Boolean).join("\n\n");
}

export function generateLinearQuiz(count: number): string {
  const variant = randomInt(8);
  const rotation = randomInt(5);
  const questions: string[] = [];
  const answerKey: string[] = [];
  const solutions: string[] = [];
  for (let index = 0; index < count; index++) {
    const number = index + 1;
    const coefficient = index + 2 + variant;
    const constant = 2 * index + 3 + variant;
    const answer = 5 + index + variant;
    const right = coefficient * answer + constant;
    const position = (index + rotation) % 5;
    const choices = Array.from({ length: 5 }, (_, column) => {
      const letter = String.fromCharCode(65 + column);
      const value = answer + column - position;
      return `${letter}) ${value}`;
    });
    const letter = String.fromCharCode(65 + position);
    questions.push(`### ${number}. Soru\n${coefficient}x + ${constant} = ${right} ise x kaçtır?\n\n${choices.join("\n")}`);
    answerKey.push(`${number}. ${letter}`);
    solutions.push(`### ${number}. Soru Çözümü\nHer iki taraftan ${constant} çıkar: ${coefficient}x = ${right - constant}. Her iki tarafı ${coefficient} sayısına böl: x = ${answer}.\n\nKontrol: ${coefficient} × ${answer} + ${constant} = ${right}. **Cevap: ${letter}) ${answer}**`);
  }
  return ["## Sorular", ...questions, "## Cevap Anahtarı", answerKey.join("\n"), "## Çözümler", ...solutions].join("\n\n");
}
