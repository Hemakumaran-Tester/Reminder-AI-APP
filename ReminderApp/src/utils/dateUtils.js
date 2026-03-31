export const toLocalISO = (year, month0, day) =>
  `${year}-${String(month0+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;

export const safeDate = (d) => {
  if (!d) return null;
  if (typeof d === 'string') {
    const s = d.includes('T') ? d.split('T')[0] : d.split(' ')[0];
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
  }
  if (d instanceof Date) {
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  return null;
};

export const formatDisplayDate = (d) => {
  const iso = safeDate(d);
  if (!iso) return 'No date';
  const [y,m,day] = iso.split('-');
  return `${day}-${m}-${y}`;
};

export const formatTime12 = (t) => {
  if (!t) return '';
  // Clean up messy inputs like "10:15.p.m."
  let clean = String(t).toLowerCase();
  
  const parts = clean.split(':');
  let h = parseInt(parts[0]) || 0;
  let m = (parts[1]||'00').replace(/[^0-9]/g, '').slice(0,2).padStart(2, '0');
  
  // Handle 12-hour logic if the input already had am/pm context
  const isPM = clean.includes('p');
  const isAM = clean.includes('a');
  
  if (isPM && h < 12) h += 12;
  if (isAM && h === 12) h = 0;

  const ampm  = h >= 12 ? 'PM' : 'AM';
  const h12   = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${String(h12).padStart(2,'0')}:${m} ${ampm}`;
};

export const time12to24 = (hour12, minute, isPM) => {
  let h = parseInt(hour12);
  if (isPM  && h !== 12) h += 12;
  if (!isPM && h === 12) h  = 0;
  return `${String(h).padStart(2,'0')}:${String(minute).padStart(2,'0')}:00`;
};

export const getTodayISO = () => {
  const n = new Date();
  return toLocalISO(n.getFullYear(), n.getMonth(), n.getDate());
};

export const getCurrentTime24 = () => {
  const n = new Date();
  return `${String(n.getHours()).padStart(2,'0')}:${String(n.getMinutes()).padStart(2,'0')}:${String(n.getSeconds()).padStart(2,'0')}`;
};

export const getDayName = (dateStr) => {
  const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  if (!dateStr) return null;
  const [y,m,d] = dateStr.split('-').map(Number);
  return DAYS[new Date(y, m-1, d).getDay()];
};

export const formatDate = (date) => {
  if (!date) return "";
  return date.split("T")[0];
};
