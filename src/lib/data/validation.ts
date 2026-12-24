import { AVATARS, MAX_BIO, MAX_MESSAGE, MAX_NICKNAME, MAX_THREAD_TITLE, MAX_TOPICS, MIN_AGE, PREFECTURES, isTopic, type AvatarId } from "../constants";
import { findContact, isSolicitation } from "../contact-guard";
import { ageOn, dateKey, isDateKey } from "../date";
import { isPhotoData, type PhotoKind } from "../photo-file";
import type { AdInput, ProfileInput, ThreadInput } from "../types";
import { AppError } from "./repository";

/** 保存先に関係なく共通の入力チェック。前後の空白を除いた値を返す */

export function rejectContact(found: string | null) {
  if (found) throw new AppError(found === "禁止用語"
    ? "「LINE」「連絡先」などの禁止用語は送れません。連絡先の交換はできません。"
    : `連絡先は送れません（${found}と判断しました）。Koiroの中だけでお話しください。`);
}

function checkBoardText(text: string) {
  rejectContact(findContact(text));
  if (isSolicitation(text)) throw new AppError("恋人や会う相手の募集と、18歳未満と分かる内容は書けません。");
}

function checkPhoto(photo: string | null, kind: PhotoKind) {
  if (photo && !isPhotoData(photo, kind)) throw new AppError("この写真は使えません。別の写真を選んでください。");
}

export function checkNickname(value: string): string {
  const nickname = value.trim();
  if (!nickname || nickname.length > MAX_NICKNAME) throw new AppError(`ニックネームは1〜${MAX_NICKNAME}文字で入力してください。`);
  rejectContact(findContact(nickname));
  if (/運営|公式|koiro|コイロ/i.test(nickname.normalize("NFKC"))) throw new AppError("運営と間違えやすいニックネームは使えません。");
  return nickname;
}

/** currentPhoto は、いま登録してある写真。変えないときは調べない */
export function checkProfile(input: ProfileInput, currentPhoto: string | null): ProfileInput & { avatar: AvatarId } {
  const nickname = checkNickname(input.nickname);
  const bio = input.bio.trim();
  const { avatar, photo, topics, prefecture } = input;
  if (!avatar || !Object.hasOwn(AVATARS, avatar)) throw new AppError("アイコンを選んでください。");
  if (photo !== currentPhoto) checkPhoto(photo, "icon");
  if (bio.length > MAX_BIO) throw new AppError(`ひとことは${MAX_BIO}文字以内で入力してください。`);
  rejectContact(findContact(bio));
  if (topics.length > MAX_TOPICS || !topics.every(isTopic)) throw new AppError(`好きな話題は${MAX_TOPICS}個まで選べます。`);
  if (prefecture && !PREFECTURES.includes(prefecture)) throw new AppError("都道府県を選び直してください。");
  return { nickname, bio, avatar, photo, topics, prefecture };
}

export function checkBirthdate(birthdate: string, now: Date) {
  if (!isDateKey(birthdate) || birthdate > dateKey(now) || birthdate < "1900-01-01") throw new AppError("生年月日を正しく入力してください。");
}
export const isAdult = (birthdate: string, now: Date) => ageOn(birthdate, now) >= MIN_AGE;
export const UNDERAGE = `${MIN_AGE}歳未満の方はご利用いただけません。`;

/** 空なら空文字を返す。送るものがないという意味で、エラーにはしない */
export function checkMessage(body: string): string {
  const text = body.trim();
  if (text.length > MAX_MESSAGE) throw new AppError(`メッセージは${MAX_MESSAGE}文字以内で入力してください。`);
  rejectContact(findContact(text));
  return text;
}

export function checkThread(input: ThreadInput): ThreadInput {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!isTopic(input.topic)) throw new AppError("話題を選んでください。");
  if (!title || title.length > MAX_THREAD_TITLE) throw new AppError(`題名は1〜${MAX_THREAD_TITLE}文字で入力してください。`);
  if (!body || body.length > MAX_MESSAGE) throw new AppError(`本文は1〜${MAX_MESSAGE}文字で入力してください。`);
  checkBoardText(title);
  checkBoardText(body);
  checkPhoto(input.photo, "thread");
  return { ...input, title, body };
}

export function checkPost(body: string, photo: string | null): string {
  const text = body.trim();
  if (!text) throw new AppError(photo ? "写真には、ひとこと添えてください。" : "返信を入力してください。");
  if (text.length > MAX_MESSAGE) throw new AppError(`返信は${MAX_MESSAGE}文字以内で入力してください。`);
  checkBoardText(text);
  checkPhoto(photo, "post");
  return text;
}

export function checkAd(input: AdInput): AdInput {
  const clean = { ...input, sponsor: input.sponsor.trim(), title: input.title.trim(), body: input.body.trim(), cta: input.cta.trim() };
  if (!clean.sponsor || !clean.title || !clean.cta) throw new AppError("企業名・見出し・ボタンの文言を入力してください。");
  if ([clean.cpm, clean.cpc, clean.monthlyFee].some((n) => !Number.isFinite(n) || n < 0)) throw new AppError("金額は0以上の数字で入力してください。");
  if (!isDateKey(clean.startDate) || !isDateKey(clean.endDate) || clean.startDate > clean.endDate) throw new AppError("掲載期間をご確認ください。");
  return clean;
}
