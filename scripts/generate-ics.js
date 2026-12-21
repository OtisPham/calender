/**
 * Generates data/calendar.ics from data/schedule.json + Lunar Events (amlich.js)
 * Enables live iCalendar subscription on Windows Calendar, Outlook, Apple Calendar, and Google Calendar:
 * URL: https://otispham.github.io/calender/data/calendar.ics
 */

const fs = require('fs');
const path = require('path');
const AmLich = require('../amlich.js');

function escapeICS(str) {
    if (!str) return '';
    return String(str)
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\n/g, '\\n');
}

function toICSDateTime(dateStr, timeStr) {
    const cleanDate = dateStr.replace(/-/g, '');
    const cleanTime = (timeStr || '00:00').replace(/:/g, '') + '00';
    return `${cleanDate}T${cleanTime}`;
}

function generateICS() {
    const schedulePath = path.join(__dirname, '..', 'data', 'schedule.json');
    const outPath = path.join(__dirname, '..', 'data', 'calendar.ics');

    let schedule = { sessions: [], personalEvents: [] };
    if (fs.existsSync(schedulePath)) {
        try {
            const parsed = JSON.parse(fs.readFileSync(schedulePath, 'utf8'));
            schedule.sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
            schedule.personalEvents = Array.isArray(parsed.personalEvents) ? parsed.personalEvents : [];
        } catch (e) {
            console.warn('Lỗi đọc schedule.json khi tạo ICS:', e.message);
        }
    }

    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//OtisPham//Lich Ca Nhan Am Lich & MindX//VI',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:Lịch Cá Nhân (Âm Lịch & MindX)',
        'X-WR-TIMEZONE:Asia/Ho_Chi_Minh',
        'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
        'X-PUBLISHED-TTL:PT15M'
    ];

    const addEvent = (uid, summary, dateStr, startTime, endTime, location, description) => {
        lines.push('BEGIN:VEVENT');
        lines.push(`UID:${uid}@otispham.github.io`);
        lines.push(`DTSTART;TZID=Asia/Ho_Chi_Minh:${toICSDateTime(dateStr, startTime)}`);
        lines.push(`DTEND;TZID=Asia/Ho_Chi_Minh:${toICSDateTime(dateStr, endTime)}`);
        lines.push(`SUMMARY:${escapeICS(summary)}`);
        if (location) lines.push(`LOCATION:${escapeICS(location)}`);
        if (description) lines.push(`DESCRIPTION:${escapeICS(description)}`);
        lines.push('END:VEVENT');
    };

    // 1. Add Lunar events for current month -1 to +6 months
    const now = new Date();
    for (let offset = -1; offset <= 6; offset++) {
        const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
        const lunarEvents = AmLich.getLunarEventsForSolarMonth(d.getFullYear(), d.getMonth() + 1);
        lunarEvents.forEach(ev => {
            addEvent(ev.id, ev.title, ev.date, ev.startTime, ev.endTime, '', ev.description);
        });
    }

    // 2. Add Teaching & Trial sessions
    schedule.sessions.forEach(sess => {
        const descParts = [];
        if (sess.branch) descParts.push(`Chi nhánh: ${sess.branch}`);
        if (sess.studentCount) descParts.push(`Sĩ số: ${sess.studentCount} HS`);
        if (sess.salaryInfo && sess.salaryInfo.salary) {
            descParts.push(`Lương ước tính: ${sess.salaryInfo.salary.toLocaleString('vi-VN')} đ`);
        }
        if (sess.note) descParts.push(`Ghi chú: ${sess.note}`);
        addEvent(
            sess.id,
            sess.title,
            sess.date,
            sess.startTime,
            sess.endTime,
            sess.location || sess.branch || '',
            descParts.join(' | ')
        );
    });

    // 3. Add Personal events
    schedule.personalEvents.forEach(p => {
        addEvent(p.id, p.title, p.date, p.startTime, p.endTime, p.location || '', p.note || '');
    });

    lines.push('END:VCALENDAR');
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, lines.join('\r\n') + '\r\n', 'utf8');
    console.log('✅ Generated data/calendar.ics successfully!');
}

if (require.main === module) {
    generateICS();
}

module.exports = { generateICS };
