"use client";

import { useLanguage } from "@/i18n/document";
import { indexCatalog, translator } from "@/i18n/locale";
import tactics from "@/i18n/tactics.json";
import { useCopy } from "@/i18n/public-client";
import { type ReactNode, type RefObject, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { getMemberDisplayName, getMemberNickname, type MembershipType } from "@/lib/club-members";
import { ArrowLeftRight, ArrowRight, BookOpen, ChevronDown, ClipboardList, Info, Layers, Move, Plus, RotateCcw, Search, Settings2, Shirt, UsersRound, Undo2, UserMinus, X } from "lucide-react";
import Image from "next/image";
import { useLineupMemberRating } from "@/components/lineup-member-rating";
import { formationLines, formationOptions, formationPositions, type Formation, type Role } from "./tactical-plan";
import { referenceYears, tacticalAge } from "./tactical-age";
import { assignedBand, canCover, checkQuotas, initialBoard, naturalBand, profiles, updateBoard, type Profile } from "./studio-rules";
import { bandName, CupOption, QuotaSummary, ReplacementFilter, RuleKey, type Filter } from "./cup-planner";
import cupStyle from "./cup.module.css";
import { OpponentPicker } from "./opponent-picker";
import studio from "./studio.module.css";
import styles from "@/components/public-signature.module.css";
import type { MemberFootballRating } from "@/lib/member-football-rating";

export type LineupMember = {
  id: string;
  nickname: string;
  membership_type: MembershipType;
  photo_url: string | null;
  shirt_number: number | null;
  birth_year_be: number | null;
  is_active: boolean;
  lineup_enabled: boolean;
};

export type OpponentTeam = {
  id: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
};

const roleNames: Record<Role, string> = {
  GK: "ผู้รักษาประตู",
  LB: "แบ็กซ้าย",
  CB: "เซ็นเตอร์แบ็ก",
  RB: "แบ็กขวา",
  LWB: "วิงแบ็กซ้าย",
  RWB: "วิงแบ็กขวา",
  DM: "กองกลางตัวรับ",
  CM: "กองกลาง",
  AM: "กองกลางตัวรุก",
  LM: "กองกลางซ้าย",
  RM: "กองกลางขวา",
  LW: "ปีกซ้าย",
  RW: "ปีกขวา",
  ST: "กองหน้าตัวเป้า",
  CF: "กองหน้าตัวกลาง",
  SS: "กองหน้าตัวต่ำ",
};

type LineupBuilderProps = {
  currentBE: number;
  members: LineupMember[];
  opponents: OpponentTeam[] | null;
  ratings?: Record<string, MemberFootballRating>;
};

type FormationResource = {
  title: string;
  type: "Article" | "Video" | "Tactical Guide";
  source: string;
  url: string;
};

type FormationGuide = {
  overview: string;
  strengths: string[];
  watchOut: string[];
  duties: string;
  resources?: FormationResource[];
};

type FormationResourceResult = {
  resources: FormationResource[];
  inheritedFrom: Formation | null;
};

type PositionRoleGuide = {
  main: string[];
  inPossession: string[];
  outOfPossession: string[];
};

const guideCopy = indexCatalog(tactics);

const positionRoleGuides: Record<string, PositionRoleGuide> = {
  GK: {
    main: ["เฝ้าประตูและสั่งการแนวรับ", "อ่านจังหวะบอลยาวและช่วยเริ่มเกมจากแดนหลัง"],
    inPossession: ["เปิดบอลให้ปลอดภัย", "เป็นตัวเลือกให้กองหลังคืนบอล", "ช่วยชะลอเกมเมื่อทีมต้องการตั้งหลัก"],
    outOfPossession: ["ยืนตำแหน่งให้พร้อมรับลูกยิง", "สื่อสารกับกองหลังตลอด", "ออกมาตัดบอลเมื่อมั่นใจ"],
  },
  LB: {
    main: ["ยืนคุมพื้นที่ริมเส้นฝั่งซ้าย", "ดูแลปีกคู่แข่งและช่วยเซ็นเตอร์แบ็ก"],
    inPossession: ["เติมเกมเมื่อมีพื้นที่", "สนับสนุนปีกซ้าย", "เปิดบอลหรือจ่ายบอลง่ายให้เพื่อน"],
    outOfPossession: ["รีบถอยกลับตำแหน่ง", "บีบไม่ให้คู่แข่งเปิดบอลง่าย", "ระวังพื้นที่ด้านหลังตัวเอง"],
  },
  RB: {
    main: ["ยืนคุมพื้นที่ริมเส้นฝั่งขวา", "ดูแลปีกคู่แข่งและช่วยเซ็นเตอร์แบ็ก"],
    inPossession: ["เติมเกมเมื่อมีพื้นที่", "สนับสนุนปีกขวา", "เปิดบอลหรือจ่ายบอลง่ายให้เพื่อน"],
    outOfPossession: ["รีบถอยกลับตำแหน่ง", "บีบไม่ให้คู่แข่งเปิดบอลง่าย", "ระวังพื้นที่ด้านหลังตัวเอง"],
  },
  CB: {
    main: ["คุมพื้นที่หน้าประตูและป้องกันกองหน้า", "สื่อสารกับเพื่อนแนวรับให้ยืนเป็นแผง"],
    inPossession: ["จ่ายบอลออกจากแดนหลังอย่างใจเย็น", "หาทางส่งให้กองกลางหรือแบ็ก", "ไม่เสี่ยงเล่นยากหน้าเขตโทษ"],
    outOfPossession: ["ประกบกองหน้าให้แน่น", "เคลียร์บอลเมื่อจำเป็น", "คุมระยะห่างกับเซ็นเตอร์อีกคน"],
  },
  LWB: {
    main: ["รับผิดชอบริมเส้นฝั่งซ้ายทั้งเกมรับและเกมรุก", "ช่วยสร้างความกว้างให้ทีม"],
    inPossession: ["เติมสูงเพื่อเปิดทางริมเส้น", "หาจังหวะครอสหรือจ่ายย้อน", "ประสานงานกับกองกลางฝั่งซ้าย"],
    outOfPossession: ["รีบถอยลงมาเป็นแนวรับ", "ปิดปีกและแบ็กคู่แข่ง", "ไม่ปล่อยพื้นที่ด้านหลังว่าง"],
  },
  RWB: {
    main: ["รับผิดชอบริมเส้นฝั่งขวาทั้งเกมรับและเกมรุก", "ช่วยสร้างความกว้างให้ทีม"],
    inPossession: ["เติมสูงเพื่อเปิดทางริมเส้น", "หาจังหวะครอสหรือจ่ายย้อน", "ประสานงานกับกองกลางฝั่งขวา"],
    outOfPossession: ["รีบถอยลงมาเป็นแนวรับ", "ปิดปีกและแบ็กคู่แข่ง", "ไม่ปล่อยพื้นที่ด้านหลังว่าง"],
  },
  DM: {
    main: ["ยืนหน้าแนวรับและคอยตัดเกม", "ปิดพื้นที่ตรงกลางไม่ให้คู่แข่งเจาะง่าย"],
    inPossession: ["รับบอลจากกองหลัง", "จ่ายบอลง่ายและคุมจังหวะ", "ช่วยเปลี่ยนแกนซ้ายขวา"],
    outOfPossession: ["อ่านจังหวะสวนกลับ", "บีบพื้นที่หน้ากรอบเขตโทษ", "ช่วยซ้อนเพื่อนเมื่อถูกเลี้ยงผ่าน"],
  },
  CM: {
    main: ["เชื่อมเกมระหว่างกองหลังกับแนวรุก", "คุมจังหวะและช่วยไล่บอลตรงกลางสนาม"],
    inPossession: ["หาช่องรับบอล", "จ่ายบอลง่ายและแม่นยำ", "ช่วยเปลี่ยนแกนซ้ายขวา"],
    outOfPossession: ["รีบไล่กดดันคนถือบอล", "ปิดช่องจ่ายบอลตรงกลาง", "ถอยช่วยแนวรับเมื่อจำเป็น"],
  },
  AM: {
    main: ["ยืนระหว่างกองกลางกับกองหน้า", "สร้างโอกาสและหาช่องจ่ายบอลสุดท้าย"],
    inPossession: ["หาพื้นที่รับบอลระหว่างไลน์", "จ่ายทะลุช่องหรือยิงเมื่อมีโอกาส", "ช่วยเชื่อมกับกองหน้า"],
    outOfPossession: ["กดดันมิดฟิลด์คู่แข่ง", "ปิดทางจ่ายบอลเข้ากลาง", "ถอยมาช่วยแดนกลางเมื่อทีมเสียเปรียบ"],
  },
  LAM: {
    main: ["ยืนตัวรุกฝั่งซ้ายและช่วยเชื่อมเกม", "หาพื้นที่ระหว่างแบ็กกับเซ็นเตอร์คู่แข่ง"],
    inPossession: ["ลากตัดเข้าในหรือจ่ายทะลุช่อง", "ประสานงานกับปีกและกองหน้า", "หาจังหวะยิงจากหน้าเขตโทษ"],
    outOfPossession: ["ช่วยบีบทางซ้าย", "ปิดตัวจ่ายบอลของคู่แข่ง", "ถอยช่วยกองกลางเมื่อจำเป็น"],
  },
  RAM: {
    main: ["ยืนตัวรุกฝั่งขวาและช่วยเชื่อมเกม", "หาพื้นที่ระหว่างแบ็กกับเซ็นเตอร์คู่แข่ง"],
    inPossession: ["ลากตัดเข้าในหรือจ่ายทะลุช่อง", "ประสานงานกับปีกและกองหน้า", "หาจังหวะยิงจากหน้าเขตโทษ"],
    outOfPossession: ["ช่วยบีบทางขวา", "ปิดตัวจ่ายบอลของคู่แข่ง", "ถอยช่วยกองกลางเมื่อจำเป็น"],
  },
  LM: {
    main: ["คุมพื้นที่ริมเส้นฝั่งซ้าย", "ช่วยทั้งเกมรุกและเกมรับด้านซ้าย"],
    inPossession: ["หาพื้นที่ริมเส้น", "เปิดบอลหรือจ่ายเข้ากลาง", "ช่วยแบ็กซ้ายเล่นบอล"],
    outOfPossession: ["ตามแบ็กหรือปีกคู่แข่ง", "ปิดทางเปิดบอล", "ถอยช่วยแบ็กซ้ายเมื่อถูกบุก"],
  },
  RM: {
    main: ["คุมพื้นที่ริมเส้นฝั่งขวา", "ช่วยทั้งเกมรุกและเกมรับด้านขวา"],
    inPossession: ["หาพื้นที่ริมเส้น", "เปิดบอลหรือจ่ายเข้ากลาง", "ช่วยแบ็กขวาเล่นบอล"],
    outOfPossession: ["ตามแบ็กหรือปีกคู่แข่ง", "ปิดทางเปิดบอล", "ถอยช่วยแบ็กขวาเมื่อถูกบุก"],
  },
  LW: {
    main: ["โจมตีริมเส้นฝั่งซ้ายและสร้างโอกาส", "ดึงแนวรับคู่แข่งให้เปิดพื้นที่"],
    inPossession: ["เลี้ยงดวลเมื่อมีจังหวะ", "เปิดบอลหรือจ่ายเข้ากลาง", "วิ่งเข้ากรอบเมื่อบอลมาจากอีกฝั่ง"],
    outOfPossession: ["ช่วยกดดันแบ็กคู่แข่ง", "ถอยช่วยริมเส้นเมื่อจำเป็น", "ไม่ปล่อยให้คู่แข่งสวนกลับง่าย"],
  },
  RW: {
    main: ["โจมตีริมเส้นฝั่งขวาและสร้างโอกาส", "ดึงแนวรับคู่แข่งให้เปิดพื้นที่"],
    inPossession: ["เลี้ยงดวลเมื่อมีจังหวะ", "เปิดบอลหรือจ่ายเข้ากลาง", "วิ่งเข้ากรอบเมื่อบอลมาจากอีกฝั่ง"],
    outOfPossession: ["ช่วยกดดันแบ็กคู่แข่ง", "ถอยช่วยริมเส้นเมื่อจำเป็น", "ไม่ปล่อยให้คู่แข่งสวนกลับง่าย"],
  },
  ST: {
    main: ["ยืนเป็นเป้าหมายในแดนหน้า", "หาจังหวะจบสกอร์และกดดันกองหลังคู่แข่ง"],
    inPossession: ["หาพื้นที่ในกรอบเขตโทษ", "พักบอลให้เพื่อนเติม", "ยิงเมื่อมีโอกาส"],
    outOfPossession: ["เริ่มกดดันจากแดนบน", "บังทางจ่ายบอลกลับหลัง", "ช่วยทีมไม่ให้คู่แข่งขึ้นเกมง่าย"],
  },
  CF: {
    main: ["เชื่อมเกมระหว่างแนวรุกและกองกลาง", "ดึงกองหลังออกจากตำแหน่งเพื่อเปิดพื้นที่"],
    inPossession: ["ถอยมารับบอลและจ่ายต่อ", "หมุนตัวหาช่องยิงหรือจ่าย", "ประสานงานกับปีกสองข้าง"],
    outOfPossession: ["กดดันเซ็นเตอร์คู่แข่ง", "ปิดทางจ่ายเข้ากลาง", "รีบกลับมาช่วยเมื่อทีมเสียบอล"],
  },
  SS: {
    main: ["เล่นหลังกองหน้าและคอยเก็บบอลจังหวะสอง", "เชื่อมเกมรุกกับหน้าเป้า"],
    inPossession: ["หาช่องระหว่างไลน์", "จ่ายบอลให้กองหน้าหรือยิงเอง", "เติมเข้ากรอบในจังหวะเหมาะสม"],
    outOfPossession: ["กดดันมิดฟิลด์รับคู่แข่ง", "ปิดทางจ่ายบอลแรก", "ถอยช่วยแดนกลางเมื่อจำเป็น"],
  },
};

const dutyText = {
  backFour:
    "กองหลังต้องยืนเป็นแผงและคุมพื้นที่ให้แน่น กองกลางต้องช่วยทั้งรับและรุก ส่วนแนวรุกต้องหาพื้นที่และช่วยกดดันคู่แข่งตั้งแต่แดนบน",
  backThree:
    "เซ็นเตอร์สามคนต้องสื่อสารกันตลอด วิงแบ็กต้องช่วยทั้งริมเส้นเกมรับและเกมรุก กองกลางต้องยืนใกล้กัน ส่วนกองหน้าต้องเป็นตัวเลือกให้เพื่อนจ่ายบอล",
  backFive:
    "แนวรับห้าคนต้องคุมพื้นที่ให้แน่น วิงแบ็กเติมเกมเมื่อมีจังหวะปลอดภัย กองกลางต้องไม่ยืนห่างกัน และกองหน้าต้องพักบอลเพื่อรอเพื่อนเติม",
};

const formationGuides: Partial<Record<Formation, FormationGuide>> = {
  "4-4-2": {
    overview: "แผนพื้นฐานที่เข้าใจง่าย เหมาะกับทีมที่ต้องการเล่นเป็นระบบ มีสองกองหน้าช่วยกันกดดันและหาจังหวะจบสกอร์",
    strengths: ["เล่นเป็นระบบ เข้าใจง่าย", "มีตัวช่วยเกมรับริมเส้น", "กองหน้าสองคนประสานงานกันได้ดี"],
    watchOut: ["แดนกลางอาจเสียเปรียบจำนวน", "ปีกต้องลงมาช่วยแบ็ก", "ถ้ายืนแบนเกินไป เกมรุกจะคาดเดาง่าย"],
    duties: dutyText.backFour,
    resources: [
      {
        title: "The 4-4-2: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/4-4-2-football-tactics-ferguson-simeone-hasenhuttl-dyche/",
      },
      {
        title: "Two up front: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/two-up-front-football-tactics-explained-simeone-conte-atletico-juventus/",
      },
      {
        title: "Formations: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/formations-football-tactics-explained-best-most-used/",
      },
    ],
  },
  "4-4-1-1": {
    overview: "คล้าย 4-4-2 แต่มีตัวสนับสนุนยืนหลังกองหน้า เหมาะกับทีมที่อยากเชื่อมเกมจากกลางไปหน้าให้แน่นขึ้น",
    strengths: ["รักษารูปทรงเกมรับได้ดี", "ตัวสนับสนุนช่วยเชื่อมเกม", "สวนกลับได้ง่ายกว่า 4-5-1"],
    watchOut: ["กองหน้าอาจโดดเดี่ยว", "ตัวสนับสนุนต้องช่วยทั้งรับและรุก", "แดนกลางต้องยืนไม่ห่างกัน"],
    duties: dutyText.backFour,
  },
  "4-3-3": {
    overview: "แผนนี้เน้นความสมดุล มีผู้เล่นแดนกลางช่วยเชื่อมเกม และมีตัวริมเส้นช่วยเปิดพื้นที่ด้านข้าง เหมาะกับทีมที่อยากบุกกดดัน",
    strengths: ["ใช้พื้นที่ริมเส้นได้ดี", "เพรสซิ่งแดนบนได้ง่าย", "แดนกลางมีตัวจ่ายบอลหลายทาง"],
    watchOut: ["แบ็กต้องระวังเติมแล้วลงไม่ทัน", "กองกลางห้ามยืนห่างกันเกินไป", "ปีกต้องช่วยเกมรับด้วย"],
    duties: dutyText.backFour,
    resources: [
      {
        title: "7 Build-Up Mistakes in a 4-3-3",
        type: "Video",
        source: "YouTube",
        url: "https://www.youtube.com/watch?v=c0dt77GtOTY",
      },
    ],
  },
  "4-2-3-1": {
    overview: "แผนที่คุมพื้นที่กลางสนามได้ดี มีมิดฟิลด์รับสองคนคอยช่วยป้องกัน และมีสามตัวรุกคอยสนับสนุนกองหน้า",
    strengths: ["กลางสนามแน่นและปลอดภัย", "มีตัวเชื่อมเกมรุกหลายคน", "ปรับเป็นรับหรือรุกได้ง่าย"],
    watchOut: ["กองหน้าอาจโดดเดี่ยว", "ตัวริมเส้นต้องลงมาช่วยเกมรับ", "ถ้ายืนชิดกันเกินไป พื้นที่จะตัน"],
    duties: dutyText.backFour,
    resources: [
      {
        title: "The 4-2-3-1: football tactics explained",
        type: "Article",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/the-4-2-3-1-football-tactics-pochettino-guardiola-flick-southgate/",
      },
      {
        title: "Fundamentals of the 4-2-3-1 formation",
        type: "Article",
        source: "Coachbetter",
        url: "https://www.coachbetter.com/blog/fundamentals-of-the-4-2-3-1-formation",
      },
      {
        title: "4-2-3-1 Formation Explained",
        type: "Video",
        source: "YouTube",
        url: "https://www.youtube.com/watch?v=e2ZMTJmNdDg",
      },
    ],
  },
  "4-1-4-1": {
    overview: "แผนที่เน้นความแน่น มีมิดฟิลด์รับหนึ่งคนคอยกันหน้าแผงหลัง เหมาะกับทีมที่อยากคุมจังหวะและไม่เปิดพื้นที่ง่าย",
    strengths: ["เกมรับสมดุล", "แดนกลางมีจำนวนผู้เล่นเยอะ", "ยืนบีบพื้นที่เป็นแผงได้ดี"],
    watchOut: ["กองหน้าตัวเดียวต้องมีคนเติมช่วย", "มิดฟิลด์รับต้องอ่านเกมดี", "เกมรุกอาจช้าเกินไป"],
    duties: dutyText.backFour,
    resources: [
      {
        title: "The 4-1-4-1 formation: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/4-1-4-1-formation-football-tactics-explained/",
      },
    ],
  },
  "4-5-1": {
    overview: "แผนที่เน้นความรัดกุม มีผู้เล่นแดนกลางห้าคน เหมาะกับทีมที่ต้องการคุมเกมหรือรับมือคู่แข่งที่แข็งกว่า",
    strengths: ["ปิดพื้นที่แดนกลางได้ดี", "เหมาะกับการรักษาสกอร์", "ปีกสวนกลับได้เร็ว"],
    watchOut: ["กองหน้าอาจขาดคนสนับสนุน", "ทีมอาจถอยลึกเกินไป", "ต้องเติมเกมรุกให้เร็วเมื่อได้บอล"],
    duties: dutyText.backFour,
    resources: [
      {
        title: "The 4-5-1 formation: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/4-5-1-formation-football-tactics/",
      },
    ],
  },
  "4-3-1-2": {
    overview: "แผนบุกตรงกลาง มีตัวรุกหลังกองหน้าสองคน เหมาะกับทีมที่ชอบเล่นบอลสั้นและเจาะตรงกลาง",
    strengths: ["ต่อบอลกลางสนามได้ดี", "กองหน้าสองคนอยู่ใกล้กัน", "ตัวรุกกลางช่วยสร้างโอกาส"],
    watchOut: ["พื้นที่ริมเส้นมีน้อย", "แบ็กต้องเติมให้ถูกจังหวะ", "อาจโดนเจาะด้านข้าง"],
    duties: dutyText.backFour,
  },
  "4-3-2-1": {
    overview: "แผนแคบที่มีตัวสนับสนุนสองคนหลังหน้าเป้า เหมาะกับทีมที่อยากเจาะช่องกลางและเล่นชิ่งสั้น",
    strengths: ["สร้างจำนวนผู้เล่นตรงกลางได้ดี", "ตัวสนับสนุนหาพื้นที่ระหว่างไลน์", "มีกองกลางสามคนช่วยกันรับ"],
    watchOut: ["แผนอาจแคบเกินไป", "แบ็กต้องใช้พลังเยอะ", "หน้าเป้าต้องมีคนเติมใกล้ๆ"],
    duties: dutyText.backFour,
    resources: [
      {
        title: "The 4-3-2-1 formation: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/4-3-2-1-formation-football-tactics/",
      },
    ],
  },
  "4-2-2-2": {
    overview: "แผนที่มีมิดฟิลด์รับสองคน ตัวสร้างเกมสองคน และกองหน้าสองคน เหมาะกับทีมที่อยากบุกกลางสนามเร็ว",
    strengths: ["บุกตรงกลางได้อันตราย", "กองหน้าสองคนช่วยเพรส", "มิดฟิลด์รับสองคนช่วยกันกันสวนกลับ"],
    watchOut: ["ริมเส้นอาจเปิดโล่ง", "ตัวรุกต้องช่วยเกมรับ", "ระยะยืนอาจแออัดเกินไป"],
    duties: dutyText.backFour,
    resources: [
      {
        title: "The 4-2-2-2: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/4-2-2-2-football-tactics-explained-rangnick-hasenhuttl-pellegrini/",
      },
    ],
  },
  "4-1-2-1-2": {
    overview: "แผนไดมอนด์ที่เน้นต่อบอลตรงกลางและมีกองหน้าสองคน เหมาะกับทีมที่มีมิดฟิลด์ขยันและเข้าใจตำแหน่ง",
    strengths: ["กลางสนามแน่นมาก", "บทบาทมิดฟิลด์รับชัดเจน", "กองหน้าสองคนช่วยกันได้ดี"],
    watchOut: ["ต้องใช้แบ็กสร้างความกว้าง", "คู่แข่งริมเส้นอาจสร้างปัญหา", "กองกลางต้องรักษาระยะให้ดี"],
    duties: dutyText.backFour,
  },
  "4-2-4": {
    overview: "แผนบุกเต็มตัว มีแนวรุกสี่คน เหมาะกับช่วงที่ต้องการประตูหรือกดดันคู่แข่งหนักๆ",
    strengths: ["มีตัวเลือกเกมรุกเยอะ", "เหมาะกับการไล่สกอร์", "ตัวริมเส้นดึงแนวรับคู่แข่งได้"],
    watchOut: ["แดนกลางอาจโดนเจาะง่าย", "ทุกคนต้องรีบลงมาช่วยรับ", "เสี่ยงโดนสวนกลับ"],
    duties: dutyText.backFour,
    resources: [
      {
        title: "The 4-2-4 formation: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/4-2-4-formation/",
      },
    ],
  },
  "3-5-2": {
    overview: "แผนหลังสามที่ใช้วิงแบ็กช่วยริมเส้นและมีกองหน้าสองคน เหมาะกับทีมที่มีวิงแบ็กฟิตและขยัน",
    strengths: ["เกมรับตรงกลางแข็งแรง", "วิงแบ็กช่วยสร้างความกว้าง", "กองหน้าสองคนประสานงานกันได้"],
    watchOut: ["วิงแบ็กต้องใช้แรงเยอะ", "พื้นที่หลังวิงแบ็กอาจเปิด", "กองกลางต้องขยับช่วยกันเป็นชุด"],
    duties: dutyText.backThree,
    resources: [
      {
        title: "The 3-5-2 formation: five key points",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/3-5-2-formation-conte-mourinho-guardiola/",
      },
      {
        title: "Why is the 3-5-2 the formation of the future?",
        type: "Article",
        source: "Coachbetter",
        url: "https://www.coachbetter.com/blog/soccer-experts-why-the-3-5-2-is-the-formation-of-the-future",
      },
      {
        title: "Formations: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/formations-football-tactics-explained-best-most-used/",
      },
      {
        title: "Wing-backs: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/wing-backs-football-tactics-explained-conte-tuchel/",
      },
    ],
  },
  "3-4-3": {
    overview: "แผนหลังสามที่มีแนวรุกสามคน เหมาะกับทีมที่อยากบุกกดดันและใช้พื้นที่ริมเส้นอย่างชัดเจน",
    strengths: ["เกมรุกมีความกว้าง", "เพรสแดนหน้าได้ดี", "เซ็นเตอร์สามคนช่วยกันรับมือสวนกลับ"],
    watchOut: ["ตัวริมเส้นต้องขึ้นลงเยอะ", "ช่องว่างระหว่างไลน์อาจเปิด", "เซ็นเตอร์ต้องมีวินัยสูง"],
    duties: dutyText.backThree,
  },
  "3-4-2-1": {
    overview: "แผนหลังสามที่มีตัวรุกสองคนคอยช่วยหน้าเป้า เหมาะกับทีมที่ชอบหาพื้นที่ระหว่างกองกลางกับกองหลังคู่แข่ง",
    strengths: ["ตัวรุกมีพื้นที่ให้เล่น", "วิงแบ็กช่วยเปิดริมเส้น", "เล่นชิ่งเร็วได้ดี"],
    watchOut: ["หน้าเป้าต้องมีคนเติมทัน", "วิงแบ็กต้องรับผิดชอบริมเส้น", "ตัวรุกต้องช่วยไล่บอล"],
    duties: dutyText.backThree,
  },
  "3-4-1-2": {
    overview: "แผนหลังสามที่มีตัวทำเกมหลังกองหน้าสองคน เหมาะกับทีมที่มีเพลย์เมกเกอร์และกองหน้าที่เล่นร่วมกันดี",
    strengths: ["มีสองกองหน้ากับตัวสร้างสรรค์เกม", "ตรงกลางมีคนเยอะ", "วิงแบ็กเติมพื้นที่ว่างได้"],
    watchOut: ["ริมเส้นขึ้นอยู่กับวิงแบ็กมาก", "เพลย์เมกเกอร์ต้องช่วยตอนเสียบอล", "หลังสามต้องสื่อสารกันตลอด"],
    duties: dutyText.backThree,
  },
  "3-3-3-1": {
    overview: "แผนแบ่งเป็นหลายชั้น มีตัวเลือกจ่ายบอลหลายจุด เหมาะกับทีมที่เข้าใจพื้นที่และเคลื่อนที่เป็นระบบ",
    strengths: ["สร้างสามเหลี่ยมจ่ายบอลได้ดี", "มีตัวเลือกตรงกลางหลายคน", "เพรสเป็นชั้นได้"],
    watchOut: ["ต้องรักษาระยะยืนให้ชัด", "เกมรับริมเส้นอาจเปิด", "ผู้เล่นต้องเข้าใจโซนของตัวเอง"],
    duties: dutyText.backThree,
  },
  "3-2-4-1": {
    overview: "แผนบุกสมัยใหม่ มีมิดฟิลด์รับสองคนและตัวรุกสี่คนหลังหน้าเป้า เหมาะกับทีมที่ครองบอลนิ่ง",
    strengths: ["สนับสนุนเกมรุกได้มาก", "มิดฟิลด์รับสองคนช่วยกันป้องกัน", "เหมาะกับการครองบอล"],
    watchOut: ["ถ้ามิดฟิลด์รับแยกกันมากจะเสี่ยง", "ตัวริมเส้นต้องรีบลงมาช่วย", "ต้องจ่ายบอลอย่างใจเย็น"],
    duties: dutyText.backThree,
    resources: [
      {
        title: "The 3-2-4-1 formation: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/3-2-4-1-formation-tactics-explained/",
      },
    ],
  },
  "3-5-1-1": {
    overview: "แผนคล้าย 3-5-2 แต่มีตัวสนับสนุนยืนหลังกองหน้า เหมาะกับทีมที่อยากแน่นกลางและสวนกลับเป็นระบบ",
    strengths: ["แดนกลางมีจำนวนเยอะ", "ตัวสนับสนุนเชื่อมเกมสวนกลับ", "วิงแบ็กช่วยคุมริมเส้น"],
    watchOut: ["กองหน้าอาจโดดเดี่ยว", "ตัวสนับสนุนต้องช่วยเกมรับ", "วิงแบ็กต้องรับภาระหนัก"],
    duties: dutyText.backThree,
  },
  "3-6-1": {
    overview: "แผนที่เน้นคุมแดนกลางมากเป็นพิเศษ เหมาะกับทีมที่ต้องการเก็บบอลและปิดพื้นที่ตรงกลาง",
    strengths: ["แดนกลางมีผู้เล่นเยอะมาก", "ครองบอลได้ดี", "ปิดช่องกลางได้แน่น"],
    watchOut: ["ต้องมีคนวิ่งทะลุเลยหน้าเป้า", "เกมรุกอาจขาดความลึก", "บทบาทแต่ละคนต้องชัดเจน"],
    duties: dutyText.backThree,
  },
  "5-3-2": {
    overview: "แผนรับแน่น มีหลังห้า กองกลางสาม และกองหน้าสองคน เหมาะกับทีมที่อยากปลอดภัยแต่ยังสวนกลับได้",
    strengths: ["เกมรับแน่นมาก", "กองหน้าสองคนช่วยสวนกลับ", "วิงแบ็กเลือกจังหวะเติมได้"],
    watchOut: ["อาจถอยลึกเกินไป", "แดนกลางอาจโดนดึงกว้าง", "วิงแบ็กต้องเติมให้ถูกจังหวะ"],
    duties: dutyText.backFive,
    resources: [
      {
        title: "In Focus: Defending in wide areas",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/in-focus-defending-in-wide-areas/",
      },
      {
        title: "Why is the 3-5-2 the formation of the future?",
        type: "Article",
        source: "Coachbetter",
        url: "https://www.coachbetter.com/blog/soccer-experts-why-the-3-5-2-is-the-formation-of-the-future",
      },
      {
        title: "Wing-backs: football tactics explained",
        type: "Tactical Guide",
        source: "Coaches’ Voice",
        url: "https://learning.coachesvoice.com/cv/wing-backs-football-tactics-explained-conte-tuchel/",
      },
    ],
  },
  "5-4-1": {
    overview: "แผนเน้นป้องกัน มีหลังห้าและกองกลางสี่คน เหมาะกับการรับมือทีมที่บุกหนักหรือรักษาสกอร์",
    strengths: ["คู่แข่งเจาะยาก", "ปิดริมเส้นได้ดี", "เหมาะกับการเจอคู่แข่งแข็ง"],
    watchOut: ["หน้าเป้าต้องการคนช่วย", "อาจโดนกดดันต่อเนื่อง", "สวนกลับต้องเร็วและแม่น"],
    duties: dutyText.backFive,
  },
  "5-2-3": {
    overview: "แผนหลังห้าที่มีแนวรุกสามคน เหมาะกับทีมที่อยากรับแน่นแล้วสวนกลับเร็วด้วยตัวริมเส้น",
    strengths: ["ฐานเกมรับมั่นคง", "สามตัวหน้าสวนกลับเร็ว", "วิงแบ็กช่วยสร้างความกว้าง"],
    watchOut: ["กองกลางตรงกลางมีแค่สองคน", "แนวรุกต้องช่วยเพรส", "ช่องว่างกลางสนามอาจเกิดง่าย"],
    duties: dutyText.backFive,
  },
  "5-2-1-2": {
    overview: "แผนรับแน่นที่มีตัวรุกกลางช่วยกองหน้าสองคน เหมาะกับทีมที่ต้องการสวนกลับตรงกลาง",
    strengths: ["สวนกลับตรงกลางได้ดี", "กองหน้าสองคนอยู่ใกล้กัน", "หลังห้าช่วยคุมริมเส้น"],
    watchOut: ["มิดฟิลด์สองคนอาจโดนรุม", "ตัวรุกกลางต้องช่วยไล่บอล", "วิงแบ็กต้องมีวินัย"],
    duties: dutyText.backFive,
  },
  "5-1-3-1": {
    overview: "แผนรัดกุม มีมิดฟิลด์รับหนึ่งคนและตัวรุกสามคนหลังหน้าเป้า เหมาะกับการรับแน่นแล้วหาจังหวะสวน",
    strengths: ["มีตัวคุมหน้าแผงหลัง", "สามตัวรุกช่วยสวนกลับได้", "หลังห้าให้ความปลอดภัย"],
    watchOut: ["มิดฟิลด์รับรับภาระหนัก", "หน้าเป้าอาจโดดเดี่ยว", "ตัวริมเส้นต้องเติมให้เร็ว"],
    duties: dutyText.backFive,
  },
  "4-1-3-2": {
    overview: "แผนหลังสี่ที่มีมิดฟิลด์รับหนึ่งคน กองกลางสามคน และกองหน้าสองคน เหมาะกับทีมที่อยากบุกแต่ยังมีตัวกันกลาง",
    strengths: ["กองหน้ามีคนช่วย", "มิดฟิลด์รับคุมพื้นที่กลาง", "แดนกลางปรับตำแหน่งได้ยืดหยุ่น"],
    watchOut: ["ริมเส้นอาจไม่แน่นพอ", "มิดฟิลด์รับต้องมีวินัย", "กองกลางห้ามเติมพร้อมกันหมด"],
    duties: dutyText.backFour,
  },
  "4-2-1-3": {
    overview: "แผนที่มีมิดฟิลด์รับสองคน ตัวสร้างเกมหนึ่งคน และแนวรุกสามคน เหมาะกับทีมที่อยากบุกแบบมีฐานรับ",
    strengths: ["ฐานเกมรับดี", "ตัวสร้างเกมเชื่อมไปแนวรุก", "ปีกช่วยเปิดพื้นที่"],
    watchOut: ["ตัวสร้างเกมอาจโดนประกบแน่น", "แบ็กต้องเลือกจังหวะเติม", "แนวรุกสามคนต้องเพรสพร้อมกัน"],
    duties: dutyText.backFour,
  },
  "4-3-3 False 9": {
    overview: "แผน 4-3-3 ที่กองหน้าตัวกลางถอยลงมาเชื่อมเกม เพื่อเปิดพื้นที่ให้ตัวริมเส้นวิ่งเข้าไปทำประตู",
    strengths: ["สร้างจำนวนผู้เล่นตรงกลางได้", "ปีกมีพื้นที่วิ่งทะลุ", "กองหลังคู่แข่งจับทางยาก"],
    watchOut: ["ต้องเคลื่อนที่ฉลาด", "อาจไม่มีตัวค้ำในกรอบ", "ปีกต้องกล้าเติมเข้าทำ"],
    duties: dutyText.backFour,
  },
  "4-3-3 Holding": {
    overview: "แผน 4-3-3 ที่มีมิดฟิลด์รับชัดเจน เหมาะกับทีมที่อยากบุกริมเส้นแต่ยังคุมเกมรับตรงกลาง",
    strengths: ["สมดุลดี", "มิดฟิลด์รับช่วยกันสวนกลับ", "แนวรุกริมเส้นเปิดพื้นที่ได้"],
    watchOut: ["มิดฟิลด์รับห้ามหลุดตำแหน่ง", "กองกลางต้องเติมช่วยเกมรุก", "แบ็กต้องรีบลงเมื่อเสียบอล"],
    duties: dutyText.backFour,
  },
  "4-3-3 Attack": {
    overview: "แผน 4-3-3 ที่ดันมิดฟิลด์ตัวหนึ่งขึ้นสูง เหมาะกับทีมที่ต้องการเพิ่มตัวรุกและกดดันคู่แข่ง",
    strengths: ["มีตัวช่วยใกล้กองหน้า", "เพรสสูงได้ดี", "สร้างโอกาสระหว่างไลน์"],
    watchOut: ["หลังแดนกลางอาจมีช่อง", "มิดฟิลด์ตัวรุกต้องลงมาช่วย", "แนวรับต้องมีคนคอยป้องกัน"],
    duties: dutyText.backFour,
  },
  "4-4-2 Diamond": {
    overview: "แผน 4-4-2 แบบไดมอนด์ เน้นการเล่นตรงกลาง มีกองหน้าสองคนและตัวทำเกมอยู่หลัง",
    strengths: ["ต่อบอลตรงกลางแข็งแรง", "บทบาทตัวทำเกมชัดเจน", "กองหน้าสองคนอยู่ใกล้กัน"],
    watchOut: ["ต้องใช้แบ็กสร้างความกว้าง", "อาจโดนโจมตีด้านข้าง", "แดนกลางต้องขยับพร้อมกัน"],
    duties: dutyText.backFour,
  },
  "4-4-2 Flat": {
    overview: "แผน 4-4-2 แบบคลาสสิก บทบาทชัดเจน เหมาะกับทีมที่ต้องการความเป็นระเบียบและเล่นง่าย",
    strengths: ["จัดทีมง่ายมาก", "สมดุลริมเส้นดี", "กองหน้าสองคนช่วยกันเพรส"],
    watchOut: ["กลางสนามอาจคนน้อยกว่า", "แนวรับกับแดนกลางห้ามห่างกัน", "ปีกต้องช่วยเกมรับ"],
    duties: dutyText.backFour,
  },
  "4-2-3-1 Wide": {
    overview: "แผน 4-2-3-1 ที่ใช้ตัวริมเส้นถ่างแนวรับคู่แข่ง เหมาะกับทีมที่มีปีกหรือผู้เล่นริมเส้นเล่นหนึ่งต่อหนึ่งได้",
    strengths: ["มีความกว้างชัดเจน", "มิดฟิลด์รับสองคนช่วยคุมกลาง", "ปีกดวลกับกองหลังคู่แข่งได้"],
    watchOut: ["หน้าเป้าต้องมีคนเติมช่วย", "ปีกต้องตามแบ็กคู่แข่ง", "มิดฟิลด์รับต้องกันสวนกลับ"],
    duties: dutyText.backFour,
  },
  "4-2-3-1 Narrow": {
    overview: "แผน 4-2-3-1 แบบแคบ ใช้ตัวรุกกลางสามคน เหมาะกับทีมที่ชอบต่อบอลสั้นและหาช่องตรงกลาง",
    strengths: ["เล่นชิ่งตรงกลางได้ดี", "มีผู้เล่นระหว่างไลน์หลายคน", "เหมาะกับบอลสั้น"],
    watchOut: ["ต้องใช้แบ็กเติมริมเส้น", "ตรงกลางอาจแออัด", "เกมรับริมเส้นอาจลงไม่ทัน"],
    duties: dutyText.backFour,
  },
};

const formationResourceParents: Partial<Record<Formation, Formation>> = {
  "4-3-3 False 9": "4-3-3",
  "4-3-3 Holding": "4-3-3",
  "4-3-3 Attack": "4-3-3",
  "4-2-3-1 Wide": "4-2-3-1",
  "4-2-3-1 Narrow": "4-2-3-1",
  "4-4-2 Flat": "4-4-2",
  "4-4-2 Diamond": "4-4-2",
  "4-4-1-1": "4-4-2",
  "3-4-3": "3-5-2",
  "3-4-2-1": "3-5-2",
  "3-4-1-2": "3-5-2",
  "3-5-1-1": "3-5-2",
  "5-4-1": "5-3-2",
  "5-2-3": "5-3-2",
  "5-2-1-2": "5-3-2",
  "5-1-3-1": "5-3-2",
};

function getFormationResources(formationName: Formation): FormationResourceResult {
  const directResources = formationGuides[formationName]?.resources ?? [];

  if (directResources.length > 0) {
    return { resources: directResources, inheritedFrom: null };
  }

  const parentFormation = formationResourceParents[formationName] ?? null;
  const parentResources = parentFormation ? (formationGuides[parentFormation]?.resources ?? []) : [];

  return {
    resources: parentResources,
    inheritedFrom: parentResources.length > 0 ? parentFormation : null,
  };
}

function formatDropdownNickname(nickname: string) {
  return getMemberNickname(nickname) || "Player";
}

function memberOptionLabel(member: LineupMember, age: number | null, ageLabel: string) {
  const number = member.shirt_number ? `#${member.shirt_number} ` : "";

  return `${number}${formatDropdownNickname(member.nickname)} ${ageLabel} ${age ?? "-"}`;
}

function matchesPlayer(member: LineupMember, query: string) {
  if (!query) return true;
  const number = String(member.shirt_number ?? "");
  if (query.startsWith("#")) return number !== "" && number === query.slice(1).trim();
  return number === query || getMemberDisplayName(member).toLowerCase().includes(query)
    || formatDropdownNickname(member.nickname).toLowerCase().includes(query);
}

const dragThreshold = 7;
type MarkerPress = {
  button: HTMLButtonElement;
  source: "pointer" | "touch-pointer" | "touch";
  id: number;
  slot: number;
  startX: number;
  startY: number;
  left: number;
  top: number;
  width: number;
  height: number;
  dragging: boolean;
};

function boundCoordinate(value: number) {
  return Math.min(95, Math.max(5, value));
}

function initials(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

const desktopQuery = "(min-width: 64rem)";
function subscribeDesktop(notify: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

function StudioSheet({ label, onClose, children, guideTrigger, opponentTrigger, confirmation }: {
  confirmation?: boolean;
  opponentTrigger?: RefObject<HTMLButtonElement | null>;
  label: string; onClose: () => void; children: ReactNode; guideTrigger?: RefObject<HTMLButtonElement | null>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const opener = opponentTrigger?.current ?? guideTrigger?.current ?? (confirmation && document.activeElement instanceof HTMLElement ? document.activeElement : null);
    dialog.showModal();
    if (opponentTrigger) dialog.querySelector("input")?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      opener?.focus({ preventScroll: true });
    };
  }, [guideTrigger, opponentTrigger, confirmation]);
  return <dialog className={studio.sheet} data-guide={guideTrigger ? true : undefined}
    data-opponents={opponentTrigger ? true : undefined} ref={ref} aria-label={label}
    role={confirmation ? "alertdialog" : undefined} aria-describedby={confirmation ? "studio-confirm-message" : undefined}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientY < rect.top || event.clientY > rect.bottom || event.clientX < rect.left || event.clientX > rect.right) onClose();
    }}>{children}</dialog>;
}

export function LineupBuilderClient({ members, opponents, currentBE, ratings = {} }: LineupBuilderProps) {
  const tr = useCopy();
  const guideText = translator(guideCopy, useLanguage().locale);
  const ratingUI = useLineupMemberRating();
  const [board, dispatch] = useReducer(updateBoard, initialBoard);
  const { current, previous } = board;
  const { formation, selectedPlayers, customPositions } = current;
  const [generalBE, setReferenceBE] = useState(currentBE);
  const [profile, setProfile] = useState<Profile>("general");
  const cup = profile === "cup28";
  const referenceBE = profiles[profile].year ?? generalBE;
  const [filter, setFilter] = useState<Filter>("all");
  const [showRules, setShowRules] = useState(false);
  const rulesTrigger = useRef<HTMLButtonElement>(null);
  const [opponentId, setOpponentId] = useState("");
  const [choosingOpponent, setChoosingOpponent] = useState(false);
  const opponentTrigger = useRef<HTMLButtonElement>(null);
  const formationInput = useRef<HTMLSelectElement>(null);
  const [movePositionsMode, setMovePositionsMode] = useState(false);
  const [tacticalZonesEnabled, setTacticalZonesEnabled] = useState(true);
  const desktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(desktopQuery).matches, () => false);
  const guideTrigger = useRef<HTMLButtonElement>(null);
  const [surface, setSurface] = useState<"tools" | "guide" | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [search, setSearch] = useState("");
  const pickerOpener = useRef<{ index: number; fromList: boolean } | null>(null);
  const markerPress = useRef<MarkerPress | null>(null);
  const suppressPointerClick = useRef(false);
  const [draggingPosition, setDraggingPosition] = useState<number | null>(null);
  const [recentlyChangedPosition, setRecentlyChangedPosition] = useState<number | null>(null);
  const [activePickerPosition, setActivePickerPosition] = useState<number | null>(null);
  const [mobileRoleGuideExpanded, setMobileRoleGuideExpanded] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const pitchRef = useRef<HTMLDivElement>(null);

  const defaultPositions = useMemo(() => formationPositions(formation), [formation]);
  const positions = useMemo(
    () =>
      defaultPositions.map((position, index) => ({
        ...position,
        ...(customPositions[index] ?? {}),
      })),
    [customPositions, defaultPositions],
  );
  function describe(position: typeof positions[number]) {
    const repeated = positions.some(slot => slot !== position && slot.label === position.label);
    const side = position.side < 0 ? tr("ฝั่งซ้าย") : position.side > 0 ? tr("ฝั่งขวา") : tr("ตรงกลาง");
    return `${position.number} · ${position.label} · ${tr(roleNames[position.label])}${repeated ? " · " + side : ""}`;
  }

  const opponent = opponents?.find((team) => team.id === opponentId) ?? null;
  const selectedIds = useMemo(
    () => new Set(Object.values(selectedPlayers).filter(Boolean)),
    [selectedPlayers],
  );
  const sortedMembers = useMemo(
    () => members
      .map(member => ({ ...member, age: tacticalAge(member.birth_year_be, referenceBE, currentBE) }))
      .sort((a, b) => (a.age ?? Infinity) - (b.age ?? Infinity) ||
        formatDropdownNickname(a.nickname).localeCompare(formatDropdownNickname(b.nickname))),
    [members, referenceBE, currentBE],
  );
  const roster = useMemo(() => new Map(sortedMembers.map(member =>
    [member.id, naturalBand(member.age)])), [sortedMembers]);
  const formationGuide = formationGuides[formation];
  const formationResources = getFormationResources(formation);
  const activePosition = activePickerPosition === null ? null : positions[activePickerPosition] ?? null;

  useEffect(() => {
    if (desktop && activePickerPosition !== null) searchInput.current?.focus({ preventScroll: true });
    // List buttons remount when the picker closes, so restore by slot, not DOM reference.
    if (activePickerPosition === null && pickerOpener.current) {
      const { index, fromList } = pickerOpener.current;
      const source = desktop && fromList ? "row" : "marker";
      document.getElementById(`studio-${source}-${index}`)?.focus({ preventScroll: true });
      pickerOpener.current = null;
    }
  }, [desktop, activePickerPosition]);

  function closePicker() {
    ratingUI.dismiss();
    setActivePickerPosition(null);
  }

  const cancelPress = useCallback(() => {
    const press = markerPress.current;
    if (!press) return;
    markerPress.current = null;
    if (press.source === "pointer" && press.button.hasPointerCapture(press.id)) {
      press.button.releasePointerCapture(press.id);
    }
    if (press.dragging) setDraggingPosition(null);
  }, []);

  useEffect(() => {
    window.addEventListener("blur", cancelPress);
    return () => window.removeEventListener("blur", cancelPress);
  }, [cancelPress]);

  function leavePicker() {
    cancelPress();
    pickerOpener.current = null;
    closePicker();
  }

  function changeFormation(value: Formation | "undo") {
    if (value === formation) return;
    dispatch(value === "undo" ? { type: "undo" } : { type: "formation", formation: value });
    setRecentlyChangedPosition(null);
    leavePicker();
    if (value === "undo") formationInput.current?.focus({ preventScroll: true });
  }

  function selectPlayer(slot: number, id: string, from?: number) {
    dispatch(from === undefined ? { type: "pick", slot, id } : { type: "swap", slot, from, id });
    setRecentlyChangedPosition(slot);
    setActivePickerPosition(null);
  }

  function clearPosition(slot: number) {
    dispatch({ type: "remove", slot });
    if (activePickerPosition === slot) closePicker();
  }

  function clearOrReset(type: "clear" | "reset") {
    dispatch({ type });
    setRecentlyChangedPosition(null);
    leavePicker();
  }

  function openPositionPicker(positionIndex: number, fromList = false) {
    if (activePickerPosition !== positionIndex) {
      setMobileRoleGuideExpanded(false);
      setFilter("all");
      setSearch("");
    }
    pickerOpener.current = { index: positionIndex, fromList };
    setActivePickerPosition(positionIndex);
  }

  function startMarkerPress(slot: number, button: HTMLButtonElement, point: ReactPointerEvent<HTMLButtonElement> | React.Touch) {
    const pointer = "pointerId" in point;
    if (pointer && (!point.isPrimary || point.button !== 0)) return;
    const press = markerPress.current;
    if (press) {
      // A real touch stays targeted at its starting marker even if pointer
      // capture is lost. Transfer ownership once; never move from both streams.
      if (!pointer && press.source === "touch-pointer" && press.button === button) {
        press.source = "touch";
        press.id = point.identifier;
      }
      return;
    }
    // Only a completed tap can activate the button after capture. The next
    // primary press starts fresh, even if the browser never sent a drag click.
    suppressPointerClick.current = movePositionsMode;
    const pitch = pitchRef.current;
    if (!movePositionsMode || !pitch) return;
    ratingUI.dismiss();
    const source = !pointer ? "touch" : point.pointerType === "touch" ? "touch-pointer" : "pointer";
    const id = pointer ? point.pointerId : point.identifier;
    if (source === "pointer") button.setPointerCapture(id);
    // Start at the rendered (possibly clamped) slot, not the grab point.
    const anchor = getComputedStyle(button.parentElement!);
    markerPress.current = {
      button, source, id, slot, dragging: false,
      startX: point.clientX, startY: point.clientY,
      left: parseFloat(anchor.left), top: parseFloat(anchor.top),
      width: pitch.clientWidth, height: pitch.clientHeight,
    };
  }

  function moveMarker(press: MarkerPress, point: { clientX: number; clientY: number }) {
    const dx = point.clientX - press.startX;
    const dy = point.clientY - press.startY;
    if (!press.dragging) {
      if (Math.hypot(dx, dy) < dragThreshold) return;
      press.dragging = true;
      setDraggingPosition(press.slot);
    }
    const x = boundCoordinate(100 * (press.left + dx) / press.width);
    const y = boundCoordinate(100 * (press.top + dy) / press.height);
    dispatch({ type: "move", slot: press.slot, point: { x, y } });
  }

  function trackMarker(event: ReactPointerEvent<HTMLButtonElement> | React.TouchEvent<HTMLButtonElement>) {
    const press = markerPress.current;
    if (!press || press.button !== event.currentTarget) return;
    const point = "changedTouches" in event
      ? press.source === "touch" && Array.from(event.changedTouches).find(t => t.identifier === press.id)
      : press.source !== "touch" && event.pointerId === press.id && event;
    if (!point) return;
    if (event.type === "pointermove" || event.type === "touchmove") return moveMarker(press, point);
    if (event.type === "pointerup" || event.type === "touchend") {
      moveMarker(press, point);
      suppressPointerClick.current = press.dragging;
    }
    cancelPress();
  }

  function nudgePosition(index: number, event: React.KeyboardEvent<HTMLButtonElement>) {
    if (!movePositionsMode || markerPress.current || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const { x, y } = positions[index];
    const dx = event.key === "ArrowLeft" ? -2 : event.key === "ArrowRight" ? 2 : 0;
    const dy = event.key === "ArrowUp" ? -2 : event.key === "ArrowDown" ? 2 : 0;
    dispatch({ type: "move", slot: index, point: { x: boundCoordinate(x + dx), y: boundCoordinate(y + dy) } });
  }

  function renderPlayerPicker(positionIndex: number) {
    const position = positions[positionIndex];
    const selectedId = selectedPlayers[positionIndex] ?? "";
    const hasSelection = Boolean(selectedId);
    const roleGuide = positionRoleGuides[position.label];
    const query = search.trim().toLowerCase();
    const results = sortedMembers.filter(member => {
      if (!matchesPlayer(member, query)) return false;
      if (!cup || filter === "all") return true;
      return !selectedIds.has(member.id) && (filter === "keeper" || canCover(roster.get(member.id) ?? null, filter));
    });

    return (
      <div className={studio.picker} key={positionIndex} onKeyDown={event => {
        if (event.key === "Escape") {
          event.preventDefault();
          closePicker();
        }
      }}>
        <div className="shrink-0 flex items-start justify-between gap-4 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-base font-semibold text-white">
              {tr("Select Player for")} <span className={studio.numberChip}>{position.number}</span> · {position.label}
              <small className={studio.roleName}>{tr(roleNames[position.label])}</small>
            </h3>
          </div>
          <button
            aria-label={tr("Close player picker")}
            className={studio.close}
            onClick={closePicker}
            type="button"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <button
          aria-expanded={mobileRoleGuideExpanded}
          className={studio.roleToggle}
          onClick={() => setMobileRoleGuideExpanded((current) => !current)}
          type="button"
        >
          {mobileRoleGuideExpanded ? tr("ซ่อนหน้าที่ตำแหน่งนี้") : tr("ดูหน้าที่ตำแหน่งนี้")}
        </button>

        <div
          className={`mt-3 shrink-0 rounded-lg border border-[#d8ad45]/20 bg-[#d8ad45]/10 p-3 ${
            mobileRoleGuideExpanded ? "block" : "hidden"
          }`}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#f4d58a]">
            {tr("หน้าที่ของตำแหน่ง")} {position.number} · {position.label}
          </p>
          {roleGuide ? (
            <div className="mt-3 grid gap-3 text-sm leading-5 text-slate-200">
              <div>
                <p className="font-semibold text-white">{tr("หน้าที่หลัก")}</p>
                <ul className="mt-2 space-y-1">
                  {roleGuide.main.map((item) => (
                    <li className="flex gap-2" key={item}>
                      <span className="mt-2 size-1 shrink-0 rounded-full bg-[#d8ad45]" />
                      {guideText(item)}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-white">{tr("ตอนทีมมีบอล")}</p>
                <ul className="mt-2 space-y-1">
                  {roleGuide.inPossession.map((item) => (
                    <li className="flex gap-2" key={item}>
                      <span className="mt-2 size-1 shrink-0 rounded-full bg-[#d8ad45]" />
                      {guideText(item)}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-white">{tr("ตอนทีมเสียบอล")}</p>
                <ul className="mt-2 space-y-1">
                  {roleGuide.outOfPossession.map((item) => (
                    <li className="flex gap-2" key={item}>
                      <span className="mt-2 size-1 shrink-0 rounded-full bg-[#d8ad45]" />
                      {guideText(item)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm font-bold text-slate-200">
              {tr("คำอธิบายตำแหน่งนี้กำลังจัดเตรียมเพิ่มเติม")}
            </p>
          )}
        </div>

        {cup && <ReplacementFilter t={guideText} target={assignedBand(board, roster, selectedId)}
          keeper={positionIndex === 0} value={filter} onChange={setFilter} />}
        <div className={studio.search}>
          <Search size={17} aria-hidden="true" />
          <input type="search" ref={searchInput} value={search} autoComplete="off"
            aria-label={tr("ค้นหาชื่อหรือเบอร์เสื้อ")} placeholder={tr("ค้นหาชื่อหรือเบอร์เสื้อ")}
            onChange={e => { ratingUI.dismiss(); setSearch(e.target.value); }} />
          {search && <button type="button" aria-label={tr("ล้างคำค้นผู้เล่น")}
            onClick={() => { setSearch(""); searchInput.current?.focus(); }}><X size={16} /></button>}
        </div>
        <div key={query + "/" + filter} className="lineup-picker-scroll mt-2 grid gap-2 overflow-y-auto pr-1">
          {!results.length ? (
            <p role="status" className="rounded-lg border border-white/10 bg-white/[0.04] p-3 text-sm font-bold text-slate-300">
              {cup && filter !== "all" ? guideText("No available players match this filter.") : sortedMembers.length ? tr("ไม่พบผู้เล่นที่ตรงกับคำค้น") : tr("No active members available.")}
            </p>
          ) : (
            results.map((member) => {
              const from = positions.findIndex((_, index) => selectedPlayers[index] === member.id);
              const assigned = from !== -1 && from !== positionIndex;
              const origin = positions[from];
              const isCurrent = selectedId === member.id;

              const label = memberOptionLabel(member, member.age, tr("· Age"));
              const identity = (
                <div key={member.id} className="flex min-w-0 gap-1"
                  onPointerMove={(event) => ratingUI.pointerPreview(event, member, ratings[member.id])} onPointerLeave={ratingUI.scheduleClose}
                  onFocus={(event) => ratingUI.focusPreview(event, member, ratings[member.id])} onBlur={ratingUI.scheduleClose}>
                {cup ? <div className={cupStyle.identity}>
                  <strong>{label}</strong>
                  {isCurrent && <small>{tr("Current")}</small>}
                  {assigned && <small>{guideText("On pitch")} · {from === 0 ? "GK" :
                    bandName(guideText, assignedBand(board, roster, member.id))}</small>}
                </div> : <button
                  className={`flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#f4d58a] ${
                    isCurrent
                      ? "border-[#d8ad45]/60 bg-[#d8ad45]/12"
                      : "border-white/10 bg-white/[0.04] hover:border-[#d8ad45]/40 hover:bg-white/[0.08]"
                  } disabled:cursor-default`}
                  disabled={assigned}
                  onClick={() => { ratingUI.dismiss(); selectPlayer(positionIndex, member.id); }}
                  type="button"
                >
                  <span className="min-w-0 wrap-anywhere text-slate-100">{label}</span>
                  {isCurrent && <span className="shrink-0 text-xs font-semibold text-[#f4d58a]">{tr("Current")}</span>}
                </button>}
                {assigned && <button type="button" className={studio.transfer}
                  aria-label={getMemberDisplayName(member) + " · " + (hasSelection
                    ? tr("สลับ {from} กับ {to}", { from: describe(origin), to: describe(position) })
                    : tr("ย้ายจาก {from} ไป {to}", { from: describe(origin), to: describe(position) }))}
                  onClick={() => { ratingUI.dismiss(); selectPlayer(positionIndex, member.id, from); }}>
                  <strong>{hasSelection ? tr("สลับ") : tr("ย้าย")}</strong>
                  <span><b className={studio.numberChip}>{origin.number}</b> {origin.label}
                    {hasSelection ? <ArrowLeftRight /> : <ArrowRight />}
                    <b className={studio.numberChip}>{position.number}</b> {position.label}</span>
                </button>}
                {ratings[member.id] ? <button type="button" aria-label={tr("ดู Football Rating {name}", {name:getMemberDisplayName(member)})} aria-haspopup="dialog"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-white/20 text-[#f4d58a] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#f4d58a] [@media(hover:hover)_and_(pointer:fine)]:hidden [@media(any-pointer:coarse)]:inline-flex"
                  onClick={(event) => { event.stopPropagation(); ratingUI.info(member, ratings[member.id], event.currentTarget); }}><Info aria-hidden="true" className="size-5" /></button> : null}
                </div>
              );
              return cup ? <CupOption key={member.id} board={board} roster={roster} filter={filter}
                id={member.id} name={label} slot={positionIndex} from={from} t={guideText}
                onApply={action => {
                  dispatch(action);
                  setRecentlyChangedPosition(positionIndex);
                  closePicker();
                }}>{identity}</CupOption> : identity;
            })
          )}
        </div>

        <div className="mt-2 grid grid-cols-2 gap-2 border-t border-white/10 pt-2">
          <button
            className="min-h-11 rounded-lg border border-[#9b1c1f]/45 px-1 py-2 text-sm font-semibold text-[#ffb4b7] transition-colors hover:bg-[#9b1c1f]/15 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!hasSelection}
            onClick={() => clearPosition(positionIndex)}
            type="button"
          >
            {tr("Clear Position")}
          </button>
          <button
            className="min-h-11 rounded-lg border border-white/15 px-1 py-2 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/10"
            onClick={closePicker}
            type="button"
          >
            {tr("Cancel")}
          </button>
        </div>
      </div>
    );
  }

  const zonesControl = (
    <button type="button" className={studio.zoneSwitch} role="switch" aria-checked={tacticalZonesEnabled}
      aria-label={tr("Tactical Zones")} onClick={() => setTacticalZonesEnabled(v => !v)}>
      <span><Layers aria-hidden="true" /> {tr("Tactical Zones")}</span>
      <span aria-hidden="true">{tacticalZonesEnabled ? tr("ON") : tr("OFF")}<i /></span>
    </button>
  );
  const resetControl = (
    <button type="button" onClick={() => clearOrReset("reset")}><RotateCcw aria-hidden="true" /> {tr("Reset Positions")}</button>
  );
  const tools = <>
    {desktop && zonesControl}
    <div className={studio.commands}>
      {desktop && resetControl}
      <button type="button" disabled={!selectedIds.size} onClick={() => { ratingUI.dismiss(); setConfirmClear(true); }}>
        <UserMinus /> {tr("Clear Players")}
      </button>
    </div>
  </>;

  const instruction = movePositionsMode
    ? desktop ? tr("ลากเพื่อย้าย · คลิกเลือกหรือเปลี่ยนผู้เล่น") : tr("ลากย้าย · แตะเลือกหรือเปลี่ยนผู้เล่น")
    : desktop ? tr("คลิกสนามหรือรายชื่อเพื่อเลือกผู้เล่น") : tr("แตะเพื่อเลือกผู้เล่น");
  const undoLabel = previous ? tr("กลับไปแผน {formation} ก่อนแก้ไขครั้งถัดไป", { formation: previous.formation }) : "";

  const guide = <div className={studio.guide}>
    <h3>{tr("คู่มือแผนการเล่น ·")} {formation}</h3>
    {formationGuide ? <>
      <h4>{tr("ภาพรวม")}</h4><p>{guideText(formationGuide.overview)}</p>
      <h4>{tr("หน้าที่โดยรวม")}</h4><p>{guideText(formationGuide.duties)}</p>
      <p className={studio.note}>{tr("ใช้คำอธิบายนี้เป็นแนวทางเบื้องต้นเท่านั้น สามารถปรับตำแหน่งและวิธีเล่นให้เหมาะกับผู้เล่น คู่แข่ง และสถานการณ์จริงในสนามได้")}</p>
      <h4>{tr("จุดเด่น")}</h4><ul>{formationGuide.strengths.map(item => <li key={item}>{guideText(item)}</li>)}</ul>
      <h4>{tr("จุดที่ต้องระวัง")}</h4><ul>{formationGuide.watchOut.map(item => <li key={item}>{guideText(item)}</li>)}</ul>
      <h4>{tr("แหล่งเรียนรู้เพิ่มเติม")}</h4>
      {formationResources.inheritedFrom && <p>{tr("แหล่งเรียนรู้นี้อ้างอิงจากแผนใกล้เคียง")} {formationResources.inheritedFrom}</p>}
      {formationResources.resources.length ? formationResources.resources.map(resource =>
        <a key={resource.url + resource.title} href={resource.url} target="_blank" rel="noopener noreferrer">
          <span>{resource.type === "Video" ? tr("ดูวิดีโอ") : resource.type === "Tactical Guide" ? tr("บทวิเคราะห์") : tr("อ่านเพิ่มเติม")} · {resource.source}</span>
          {resource.title}
        </a>) : <p>{tr("ยังไม่มีแหล่งเรียนรู้เพิ่มเติมสำหรับแผนนี้")}</p>}
      <p className={studio.note}>{tr("แหล่งเรียนรู้เหล่านี้เป็นข้อมูลประกอบเท่านั้น การนำไปใช้จริงควรปรับให้เหมาะกับผู้เล่นและสถานการณ์ของทีม")}</p>
    </> : <p>{tr("คำอธิบายแผนนี้กำลังจัดเตรียมเพิ่มเติม")}</p>}
  </div>;

  const players = activePickerPosition !== null && activePosition ? renderPlayerPicker(activePickerPosition) : <div className={studio.squad}>
    <ol>{positions.map((position, i) => {
      const member = members.find(person => person.id === selectedPlayers[i]);
      const name = member ? getMemberDisplayName(member) : tr("เพิ่มผู้เล่น");
      return <li key={i}>
        <button type="button" id={`studio-row-${i}`} data-empty={member ? undefined : true}
          onClick={() => openPositionPicker(i, true)} title={describe(position) + " · " + name}
          aria-label={describe(position) + " · " + name + (member ? " · " + tr("เปลี่ยนผู้เล่น") : "")}>
          <b><span className={studio.numberChip}>{position.number}</span>{position.label}</b><span>{name}</span>
          {member ? <ArrowLeftRight size={15} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
        </button>
      </li>;
    })}</ol>
  </div>;

  const mobilePanel = activePickerPosition !== null ? "players" : surface;
  const openPanel = surface === "guide" ? "guide" : desktop ? null : mobilePanel;
  function openGuide() {
    if (draggingPosition !== null) return;
    ratingUI.dismiss();
    setSurface("guide");
  }
  function closePanel() {
    if (openPanel === "players") closePicker();
    setSurface(null);
  }

  const confirmationTitle = tr("ล้างรายชื่อชุดเริ่มเกมหรือไม่");

  return (
    <main className={`${styles.surface} ${studio.page}`}>
      <div className={studio.workspace}>
        <header className={studio.title}>
          <div><span className={studio.emblem}><ClipboardList aria-hidden="true" /></span><h1><span>KSW Tactical </span>Studio</h1></div>
          <div className={cupStyle.profiles} role="group" aria-label={guideText("Planning mode")}>
            {(["general", "cup28"] as const).map(mode => <button key={mode} type="button"
              aria-pressed={profile === mode} data-profile={mode}
              aria-label={guideText(mode === "general" ? "General" : "Lawyers Cup 28 · General")}
              onClick={() => {
                if (mode !== profile) { leavePicker(); setProfile(mode); }
              }}>{guideText(mode === "general" ? "General" : "Cup 28")}</button>)}
          </div>
          <span className={studio.status} aria-live="polite"><Shirt size={16} aria-hidden="true" /> {selectedIds.size} / 11 <span>{tr("ชุดเริ่มเกม")}</span></span>
        </header>
        <div className={studio.grid}>
          <section className={studio.setup} aria-label={tr("Match Setup")}>
            <h2><Settings2 aria-hidden="true" /> {tr("Match Setup")}</h2>
            <div className={studio.selectors}>
              <label>{tr("Opponent")}
                <button className={studio.opponentTrigger} type="button" ref={opponentTrigger}
                  aria-label={tr("Opponent")} aria-haspopup="dialog" aria-expanded={choosingOpponent} disabled={!opponents}
                  aria-describedby={opponents ? "opponent-current" : "opponent-unavailable"}
                  onClick={() => setChoosingOpponent(true)}>
                  <span id="opponent-current">{opponents ? opponent?.name ?? tr("No Opponent") : tr("ไม่พร้อมใช้งาน")}</span>
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
              </label>
              <label>{tr("Formation")}<select id="studio-formation" ref={formationInput} value={formation} onChange={e => changeFormation(e.target.value as Formation)}>
                {formationOptions.map(option => <option key={option}>{option}</option>)}
              </select></label>
              <label>{tr("Age in BE")}
                <select id="studio-age-year" disabled={cup} value={referenceBE} aria-describedby="studio-age-help"
                  onChange={event => setReferenceBE(Number(event.target.value))}>
                  {(cup ? [referenceBE] : referenceYears(currentBE)).map(year => <option key={year}>{year}</option>)}
                </select>
              </label>
              <span id="studio-age-help" className="sr-only">{tr("Age is the selected Buddhist year minus birth year.")}</span>
            </div>
            {!opponents && <p id="opponent-unavailable" className={studio.opponentError} role="status">
              {tr("โหลดคู่แข่งไม่ได้ กรุณาโหลดหน้าใหม่")}
            </p>}
            <div className={studio.toolBar}>
              {!desktop && <button type="button" onClick={() => setSurface("tools")}><Settings2 /> {tr("Tools")}</button>}
              <button type="button" ref={guideTrigger} aria-haspopup="dialog" disabled={draggingPosition !== null}
                onClick={openGuide}><BookOpen aria-hidden="true" /> {tr("Formation Guide")}</button>
              {!desktop && resetControl}
            </div>
            <div className={studio.mode}>
              <button type="button" className={studio.zoneSwitch} role="switch" aria-checked={movePositionsMode}
                aria-label={tr("Move Positions")} aria-describedby="studio-instruction"
                onClick={() => { leavePicker(); setMovePositionsMode(value => !value); }}>
                <span><Move aria-hidden="true" /> {tr("Move Positions")}</span>
                <span aria-hidden="true">{movePositionsMode ? tr("ON") : tr("OFF")}<i /></span>
              </button>
              {!desktop && zonesControl}
              {previous && <button type="button" className={studio.undo} aria-label={tr("ย้อนกลับ") + " · " + undoLabel} title={undoLabel}
                onClick={() => changeFormation("undo")}><Undo2 aria-hidden="true" />{tr("ย้อนกลับ")}</button>}
              <p className={studio.instruction} id="studio-instruction" role="status">
                {previous && <span key={formation} className={studio.feedback}>
                  {selectedIds.size ? tr("คงรายชื่อแล้ว") : tr("ปรับแผนแล้ว")}
                </span>}
                <span>{instruction}</span>
              </p>
            </div>
            {desktop && tools}
          </section>
          {cup && <QuotaSummary t={guideText} result={checkQuotas(board, roster)} trigger={rulesTrigger}
            onRules={() => { ratingUI.dismiss(); setShowRules(true); }} />}
          <section className={studio.field} aria-label={tr("Tactical pitch")}>
            <div className={studio.fixture}>
              <Shirt size={17} aria-hidden="true" />
              <h2 title={opponent ? `KSW L.C. vs ${opponent.name}` : "KSW L.C."}>KSW L.C.{opponent && <> <small>{tr("vs")}</small> {opponent.name}</>}</h2>
              {opponent && (opponent.logo_url ? <Image unoptimized src={opponent.logo_url} width={26} height={26} alt="" /> : <small>{initials(opponent.short_name || opponent.name)}</small>)}
              <b>{formation}</b>
            </div>

            <div className={studio.pitchStage}><div
              className={`${studio.pitch} lineup-premium-pitch relative overflow-hidden rounded-md border ${
                movePositionsMode ? "border-[#f4d58a] ring-2 ring-[#d8ad45]/25" : "border-[#d8ad45]/40"
              }`}
              data-lines={formationLines(formation)}
              ref={pitchRef}
            >
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.14),transparent_24%),radial-gradient(circle_at_bottom,rgba(6,20,38,0.35),transparent_32%)]" />
              <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(255,255,255,0.04)_0_12.5%,transparent_12.5%_25%,rgba(255,255,255,0.035)_25%_37.5%,transparent_37.5%_50%,rgba(255,255,255,0.035)_50%_62.5%,transparent_62.5%_75%,rgba(255,255,255,0.035)_75%_87.5%,transparent_87.5%_100%)]" />
              <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(115deg,rgba(255,255,255,0.035)_0_1px,transparent_1px_14px)] opacity-60" />

              {tacticalZonesEnabled ? (
                <div className="pointer-events-none absolute inset-4 z-10 overflow-hidden rounded-xl">
                  <div className="absolute inset-x-0 bottom-0 h-1/3 bg-[#0c3554]/25" />
                  <div className="absolute inset-x-0 top-1/3 h-1/3 bg-[#d8ad45]/10" />
                  <div className="absolute inset-x-0 top-0 h-1/3 bg-[#d8ad45]/16" />
                  <div className="absolute inset-y-0 left-0 w-[17%] bg-white/[0.055]" />
                  <div className="absolute inset-y-0 right-0 w-[17%] bg-white/[0.055]" />
                  <div className="absolute inset-y-0 left-[28%] w-[12%] bg-[#f4d58a]/[0.075]" />
                  <div className="absolute inset-y-0 right-[28%] w-[12%] bg-[#f4d58a]/[0.075]" />
                  <span className="absolute bottom-[17%] left-1/2 hidden -translate-x-1/2 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/35 sm:block">
                    {tr("Defensive")}
                  </span>
                  <span className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/35 sm:block">
                    {tr("Midfield")}
                  </span>
                  <span className="absolute left-1/2 top-[15%] hidden -translate-x-1/2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#f4d58a]/45 sm:block">
                    {tr("Attacking")}
                  </span>
                  <span className="absolute left-[8%] top-1/2 hidden -translate-y-1/2 rotate-[-90deg] text-[9px] font-semibold uppercase tracking-[0.2em] text-white/30 sm:block">
                    {tr("Wide")}
                  </span>
                  <span className="absolute right-[8%] top-1/2 hidden -translate-y-1/2 rotate-90 text-[9px] font-semibold uppercase tracking-[0.2em] text-white/30 sm:block">
                    {tr("Wide")}
                  </span>
                  <span className="absolute left-[34%] top-[46%] hidden -translate-x-1/2 rotate-[-90deg] text-[8px] font-semibold uppercase tracking-[0.16em] text-[#f4d58a]/35 sm:block">
                    {tr("Half Space")}
                  </span>
                  <span className="absolute right-[34%] top-[46%] hidden translate-x-1/2 rotate-90 text-[8px] font-semibold uppercase tracking-[0.16em] text-[#f4d58a]/35 sm:block">
                    {tr("Half Space")}
                  </span>
                </div>
              ) : null}

              <div aria-hidden="true" className="pointer-events-none absolute inset-4 z-20 border-2 border-white/55 shadow-[inset_0_0_26px_rgba(255,255,255,0.08)]">
                <svg className="size-full text-white/45" viewBox="0 0 100 136" preserveAspectRatio="none" fill="none" focusable="false">
                  <g stroke="currentColor" strokeWidth="2">
                    <path d="M0 68 H100" vectorEffect="non-scaling-stroke" />
                    <circle cx="50" cy="68" r="13" vectorEffect="non-scaling-stroke" />
                  </g>
                  <circle cx="50" cy="68" r="0.7" fill="currentColor" />
                  {[0, 180].map(angle => (
                    <g key={angle} transform={`rotate(${angle} 50 68)`}>
                      <path d="M21 0 V18 H79 V0 M37 0 V6 H63 V0" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                      <path d="M40.8 18 A11 11 0 0 0 59.2 18" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                      <circle cx="50" cy="12" r="0.7" fill="currentColor" />
                    </g>
                  ))}
                </svg>
              </div>
              <div className="pointer-events-none absolute inset-0 z-30 shadow-[inset_0_0_70px_rgba(0,0,0,0.36)]" />

              {positions.map((position, index) => {
                const member = sortedMembers.find((item) => item.id === selectedPlayers[index]);
                const hasSelectedPlayer = Boolean(member);
                const age = member?.age;
                const description = describe(position);
                const band = cup && member ? assignedBand(board, roster, member.id) : null;
                const assignment = cup && member ? " · " + (index === 0 ? "GK" :
                  guideText("Assigned band") + " " + bandName(guideText, band)) : "";

                return (
                  <div
                    className={studio.slot}
                    key={`${formation}-preview-${index}-${position.label}`}
                    style={{ left: `clamp(var(--half-slot), ${position.x}%, calc(100% - var(--half-slot)))`, top: `clamp(2.6rem, ${position.y}%, calc(100% - 2.6rem))` }}
                  >
                    <button
                      id={`studio-marker-${index}`}
                      aria-describedby={member ? `studio-player-${index} studio-instruction` : "studio-instruction"}
                      aria-keyshortcuts={movePositionsMode ? "ArrowUp ArrowDown ArrowLeft ArrowRight" : undefined}
                      onKeyDown={event => nudgePosition(index, event)}
                      aria-label={tr("Select player for {slot}", {slot: description})}
                      className={`lineup-marker group relative flex flex-col items-center appearance-none border-0 bg-transparent p-0 outline-none ${
                        hasSelectedPlayer ? "lineup-marker-selected" : "lineup-marker-empty"
                      } ${movePositionsMode ? "lineup-marker-movable" : "cursor-pointer"} ${
                        draggingPosition === index ? "lineup-marker-dragging" : ""
                      } ${recentlyChangedPosition === index ? "lineup-marker-bounce" : ""}`}
                      onPointerEnter={(event) => { if (member && !movePositionsMode) ratingUI.pointerPreview(event, member, ratings[member.id]); }}
                      title={member ? `${description} · ${getMemberDisplayName(member)} ${tr("· Age")} ${age ?? "-"}${assignment}` : description}
                      onPointerLeave={ratingUI.scheduleClose}
                      onFocus={(event) => { if (member && !movePositionsMode && (activePickerPosition !== null || !pickerOpener.current)) ratingUI.focusPreview(event, member, ratings[member.id]); }}
                      onBlur={ratingUI.scheduleClose}
                      onClick={(event) => {
                        if (event.detail !== 0 && suppressPointerClick.current) return;
                        if (member && ratingUI.isTouchClick(event)) {
                          ratingUI.actions(member, ratings[member.id], event.currentTarget, { change: () => openPositionPicker(index), clear: () => clearPosition(index) });
                        } else { ratingUI.dismiss(); openPositionPicker(index); }
                      }}
                      onPointerDown={event => startMarkerPress(index, event.currentTarget, event)}
                      onPointerMove={trackMarker}
                      onPointerUp={trackMarker}
                      onPointerCancel={trackMarker}
                      onLostPointerCapture={trackMarker}
                      onTouchStart={event => {
                        if (event.touches.length === 1) startMarkerPress(index, event.currentTarget, event.touches[0]);
                      }}
                      onTouchMove={trackMarker}
                      onTouchEnd={trackMarker}
                      onTouchCancel={trackMarker}
                      onAnimationEnd={() => {
                        if (recentlyChangedPosition === index) {
                          setRecentlyChangedPosition(null);
                        }
                      }}
                      type="button"
                    >
                      <div
                        data-band={band ?? undefined}
                        className={`lineup-marker-circle relative z-10 flex size-10 items-center justify-center overflow-hidden rounded-full shadow-sm transition duration-300 ${
                          member
                            ? "border-4 border-[#e4c17b] bg-[#061426]"
                            : "border-2 border-white/55 bg-white/15"
                        }`}
                      >
                        {member?.photo_url ? (
                          <Image unoptimized draggable={false} loading="eager" width={64} height={64}
                            alt={getMemberDisplayName(member)}
                            className="h-full w-full object-cover object-center"
                            src={member.photo_url}
                          />
                        ) : member ? (
                          <span className="text-xs font-semibold text-[#f4d58a] sm:text-sm">
                            {member.shirt_number ? `#${member.shirt_number}` : initials(formatDropdownNickname(member.nickname))}
                          </span>
                        ) : (
                          <span className={studio.emptyNumber}><b className={studio.numberChip}>{position.number}</b><small>{position.label}</small></span>
                        )}
                      </div>
                      {member && position.label === "GK" && <small aria-hidden="true" className={studio.compactKeeper}>GK</small>}
                      {member?.photo_url && member.shirt_number && <span className={studio.compactShirt} data-keeper={position.label === "GK" || undefined}>#{member.shirt_number}</span>}
                      {member && <span aria-hidden="true" className={`${studio.numberChip} ${studio.slotNumber}`}>{position.number}</span>}
                      {member && cup && index !== 0 && <small className={cupStyle.tag} data-band={band ?? undefined}
                        aria-hidden="true">{band ? "B" + band : "?"}</small>}
                    </button>
                    {member && <div className={studio.nameplate} title={getMemberDisplayName(member)}>
                      <span className="sr-only" id={`studio-player-${index}`}>{getMemberDisplayName(member)} · #{member.shirt_number ?? "-"} {tr("· Age")} {age ?? "-"}{assignment}</span>
                      <strong>{formatDropdownNickname(member.nickname)}</strong>
                      <span className={studio.ageLine}>
                        <b>{member.photo_url && member.shirt_number && position.label !== "GK" ? `#${member.shirt_number}` : position.label} ·</b>
                        {age ?? "-"}
                      </span>
                    </div>}
                  </div>
                );
              })}
            </div></div>
          </section>
          {desktop && <aside className={studio.context} aria-label={tr("Lineup workspace")}>
            <h2 className={studio.panelTitle} id="studio-players"><UsersRound aria-hidden="true" /> {activePickerPosition === null ? tr("รายชื่อชุดเริ่มเกม") : tr("Players")}</h2>
            <section className={studio.panel} aria-labelledby="studio-players" tabIndex={0}>
              {players}
            </section>
          </aside>}
        </div>
      </div>
      {showRules && <StudioSheet label={guideText("Starting XI age quotas")} guideTrigger={rulesTrigger}
        onClose={() => setShowRules(false)}>
        <div className={studio.sheetHeading}><h2>{guideText("Starting XI age quotas")}</h2>
          <button type="button" className={studio.close} aria-label={tr("Close panel")} onClick={() => setShowRules(false)}><X size={18} /></button>
        </div>
        <div className={studio.guide}><RuleKey t={guideText} /></div>
      </StudioSheet>}
      {choosingOpponent && opponents && <StudioSheet label={tr("Opponent")} opponentTrigger={opponentTrigger}
        onClose={() => setChoosingOpponent(false)}>
        <OpponentPicker teams={opponents} selectedId={opponentId} onClose={() => setChoosingOpponent(false)}
          onSelect={id => { setOpponentId(id); setChoosingOpponent(false); }} />
      </StudioSheet>}
      {openPanel && <StudioSheet key={openPanel} label={openPanel === "players" ? tr("Player picker") : openPanel === "guide" ? tr("Formation Guide") : tr("Pitch tools")}
        guideTrigger={openPanel === "guide" ? guideTrigger : undefined} onClose={closePanel}>
        {openPanel !== "players" && <div className={studio.sheetHeading}><h2>{openPanel === "tools" ? tr("Pitch tools") : tr("Formation Guide")}</h2>
          <button type="button" className={studio.close} aria-label={tr("Close panel")} onClick={closePanel}><X size={18} /></button></div>}
        {openPanel === "players" ? players : openPanel === "guide" ? guide : tools}
        {openPanel === "players" && ratingUI.overlay}
      </StudioSheet>}
      {!openPanel && ratingUI.overlay}
      {confirmClear && <StudioSheet label={confirmationTitle} confirmation onClose={() => setConfirmClear(false)}>
        <h2>{confirmationTitle}</h2>
        <p id="studio-confirm-message">{tr("นำผู้เล่นออกจากสนามโดยคงตำแหน่งที่จัดไว้")}</p>
        <div className={studio.commands}>
          <button type="button" onClick={() => setConfirmClear(false)}>{tr("Cancel")}</button>
          <button type="button" onClick={() => { clearOrReset("clear"); setConfirmClear(false); }}>{tr("Clear Players")}</button>
        </div>
      </StudioSheet>}

      <style jsx>{`
        .lineup-premium-pitch {
          background:
            radial-gradient(circle at 50% 36%, rgba(244, 213, 138, 0.14), transparent 28%),
            radial-gradient(circle at 50% 15%, rgba(255, 255, 255, 0.12), transparent 24%),
            linear-gradient(180deg, rgba(6, 20, 38, 0.18), transparent 22%, transparent 78%, rgba(6, 20, 38, 0.36)),
            repeating-linear-gradient(
              90deg,
              rgba(48, 138, 78, 0.92) 0%,
              rgba(48, 138, 78, 0.92) 10%,
              rgba(27, 112, 68, 0.96) 10%,
              rgba(27, 112, 68, 0.96) 20%
            ),
            linear-gradient(180deg, #2c8f52 0%, #176f46 48%, #0d4f38 100%);
          box-shadow:
            inset 0 0 72px rgba(0, 0, 0, 0.42),
            inset 0 0 0 1px rgba(255, 255, 255, 0.08),
            0 22px 52px rgba(0, 0, 0, 0.28),
            0 0 38px rgba(216, 173, 69, 0.14);
        }

        .lineup-marker {
          transform-origin: center bottom;
          filter: drop-shadow(0 10px 16px rgba(0, 0, 0, 0.28));
        }

        .lineup-marker-movable {
          cursor: grab;
          touch-action: none;
          -webkit-touch-callout: none;
          -webkit-user-select: none;
          user-select: none;
        }

        .lineup-marker-dragging {
          cursor: grabbing;
          filter: drop-shadow(0 0 5px #f4d58a);
        }

        .lineup-marker-selected .lineup-marker-circle {
          box-shadow:
            0 0 0 3px rgba(216, 173, 69, 0.14),
            0 14px 24px rgba(0, 0, 0, 0.34),
            0 0 20px rgba(216, 173, 69, 0.22);
        }

        .lineup-marker-selected:not(.lineup-marker-movable):hover,
        .lineup-marker-selected:not(.lineup-marker-movable):focus-visible {
          transform: translateY(-4px);
        }

        .lineup-marker-selected:hover .lineup-marker-circle,
        .lineup-marker-selected:focus-visible .lineup-marker-circle {
          box-shadow:
            0 0 0 3px rgba(244, 213, 138, 0.18),
            0 18px 30px rgba(0, 0, 0, 0.38),
            0 0 26px rgba(216, 173, 69, 0.32);
        }

        .lineup-marker-empty:not(.lineup-marker-dragging) {
          animation: lineup-empty-pulse 2.8s ease-in-out infinite;
        }

        .lineup-marker-bounce {
          animation: lineup-marker-bounce 460ms cubic-bezier(0.2, 0.78, 0.25, 1);
        }

        .lineup-picker-scroll {
          scrollbar-color: rgba(216, 173, 69, 0.72) rgba(255, 255, 255, 0.08);
          scrollbar-width: thin;
        }

        .lineup-picker-scroll::-webkit-scrollbar {
          width: 8px;
        }

        .lineup-picker-scroll::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.08);
          border-radius: 999px;
        }

        .lineup-picker-scroll::-webkit-scrollbar-thumb {
          background: rgba(216, 173, 69, 0.72);
          border-radius: 999px;
        }

        @keyframes lineup-marker-bounce {
          0% {
            transform: translateY(0) scale(0.96);
            opacity: 0.86;
          }
          45% {
            transform: translateY(-10px) scale(1.04);
            opacity: 1;
          }
          72% {
            transform: translateY(2px) scale(0.99);
          }
          100% {
            transform: translateY(0) scale(1);
          }
        }

        @keyframes lineup-empty-pulse {
          0%,
          100% {
            filter: drop-shadow(0 8px 12px rgba(0, 0, 0, 0.18));
          }
          50% {
            filter: drop-shadow(0 0 16px rgba(255, 255, 255, 0.22));
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .lineup-marker,
          .lineup-marker-empty,
          .lineup-marker-bounce,
          .lineup-marker-circle {
            animation: none !important;
            transition: none !important;
          }
        }
      `}</style>
    </main>
  );
}
