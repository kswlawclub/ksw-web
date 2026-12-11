type RoundCopy = (key: string, values?: Record<string, string | number>) => string;

// Translate only generator labels. A club-authored title is never a dictionary key.
export function knockoutRoundText(label: string, tr: RoundCopy) {
  switch (label.toLowerCase()) {
    case "final": return tr("รอบชิงชนะเลิศ");
    case "semifinal": return tr("รอบรองชนะเลิศ");
    case "quarterfinal": return tr("รอบก่อนรองชนะเลิศ");
    case "preliminary": return tr("รอบคัดเลือก");
    case "group stage": return tr("รอบแบ่งกลุ่ม");
  }
  const size = /^round of (\d+)$/i.exec(label);
  if (size) return tr("รอบ {count} ทีม", { count: size[1] });
  const number = /^round (\d+)$/i.exec(label);
  return number ? tr("รอบที่ {round}", { round: number[1] }) : label;
}
