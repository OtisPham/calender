/**
 * Automated Telegram Notification Script for Lịch Cá Nhân (Âm Lịch & MindX)
 * Runs via GitHub Actions cron (06:00 & 19:00 UTC+7) or manual workflow_dispatch.
 * Zero external npm dependencies — uses built-in Node.js modules + ../amlich.js.
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const AmLich = require('../amlich.js');

const DAY_NAMES = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

function escapeHTML(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function getVietnamDate(offsetDays = 0) {
    // Compute current time shifted to UTC+7 (Vietnam timezone)
    const nowUtc = new Date();
    const vnMillis = nowUtc.getTime() + 7 * 60 * 60 * 1000 + offsetDays * 24 * 60 * 60 * 1000;
    const vn = new Date(vnMillis);
    const y = vn.getUTCFullYear();
    const m = vn.getUTCMonth() + 1;
    const d = vn.getUTCDate();
    const dow = vn.getUTCDay();
    const hour = vn.getUTCHours();
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const vnFormatted = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
    return { y, m, d, dow, hour, iso, vnFormatted };
}

function loadScheduleData() {
    const filePath = path.join(__dirname, '..', 'data', 'schedule.json');
    if (!fs.existsSync(filePath)) {
        return { sessions: [], personalEvents: [] };
    }
    try {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        return {
            sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
            personalEvents: Array.isArray(parsed.personalEvents) ? parsed.personalEvents : []
        };
    } catch (err) {
        console.warn('Không đọc được data/schedule.json:', err.message);
        return { sessions: [], personalEvents: [] };
    }
}

function getEventsForDate(dateInfo, scheduleData) {
    const { y, m, d, iso } = dateInfo;
    const events = [];

    // 1. Lunar events from amlich.js
    const lunarEvents = AmLich.getLunarEventsForSolarMonth(y, m).filter(ev => ev.date === iso);
    events.push(...lunarEvents);

    // 2. Teaching sessions from data/schedule.json
    scheduleData.sessions.forEach(sess => {
        if (sess.date === iso) {
            events.push({ ...sess, category: 'teaching' });
        }
    });

    // 3. Personal events from data/schedule.json
    scheduleData.personalEvents.forEach(p => {
        if (p.date === iso) {
            events.push({ ...p, category: 'personal' });
        }
    });

    events.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));

    const lunar = AmLich.convertSolar2Lunar(d, m, y, 7.0);
    const lunarStr = `${lunar[0]}/${lunar[1]}${lunar[3] === 1 ? ' (Nhuận)' : ''} ÂL`;

    return { events, lunarStr };
}

function formatCurrency(val) {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val || 0);
}

function formatTeachingLine(ev) {
    const timeRange = `${ev.startTime} - ${ev.endTime}`;
    const courseName = ev.courseTitle || ev.title || 'Lớp dạy';
    const maxW = ev.totalWeeks || (ev.role === 'TA' ? 13 : 15);
    const sessionNum = ev.weekNumber ? `Buổi ${ev.weekNumber}/${maxW}` : '';
    const jobLabel = ev.jobType === 'trial' ? '🎯 Trial' : ev.jobType === 'makeup' ? '🔄 Dạy bù' : (ev.role === 'TA' ? '🧑‍🏫 TA' : '👨‍🏫 LEC');
    const branchText = ev.branch ? escapeHTML(ev.branch) : 'MindX';
    const roomText = (ev.location && ev.location !== ev.branch) ? ` (${escapeHTML(ev.location)})` : '';
    const studentText = ev.studentCount ? `${ev.studentCount} HS` : '';
    const salaryText = ev.salaryInfo && ev.salaryInfo.salary ? formatCurrency(ev.salaryInfo.salary) : '';

    let line = `📚 <b>[${timeRange}] ${escapeHTML(courseName)}</b>`;
    if (sessionNum) line += ` — <b>${sessionNum}</b>`;
    line += `\n   • ${jobLabel}${studentText ? ` (${studentText})` : ''} | 🏢 ${branchText}${roomText}`;
    if (salaryText) line += `\n   • 💰 Lương buổi này: <b>${salaryText}</b>`;
    if (ev.note) line += `\n   • 📝 Ghi chú: <i>${escapeHTML(ev.note)}</i>`;
    return line + '\n';
}

function formatTelegramDigest(dateInfo, scheduleData, heading) {
    const { events, lunarStr } = getEventsForDate(dateInfo, scheduleData);
    if (events.length === 0) return null;

    let msg = `<b>${heading} ${DAY_NAMES[dateInfo.dow]}, ${dateInfo.vnFormatted}</b>\n`;
    msg += `🌙 Âm lịch: <i>${lunarStr}</i>\n`;
    msg += `────────────────────\n`;

    events.forEach(ev => {
        const timeRange = `${ev.startTime} - ${ev.endTime}`;
        if (ev.type === 'phong_sanh') {
            msg += `🕊️ <b>[${timeRange}] ${escapeHTML(ev.title)}</b>\n`;
        } else if (ev.type === 'sam_hoi') {
            msg += `📿 <b>[${timeRange}] ${escapeHTML(ev.title)}</b>\n`;
        } else if (ev.category === 'teaching') {
            msg += formatTeachingLine(ev);
        } else {
            const loc = ev.location ? ` (${escapeHTML(ev.location)})` : '';
            msg += `📌 <b>[${timeRange}] ${escapeHTML(ev.title)}</b>${loc}\n`;
        }
    });

    msg += `\n🔗 <a href="https://otispham.github.io/calender/">Mở Lịch Cá Nhân</a>`;
    return msg;
}

function sendTelegram(botToken, chatId, htmlText) {
    return new Promise((resolve, reject) => {
        const payload = JSON.stringify({
            chat_id: chatId,
            text: htmlText,
            parse_mode: 'HTML',
            disable_web_page_preview: true
        });

        const req = https.request({
            hostname: 'api.telegram.org',
            path: `/bot${encodeURIComponent(botToken)}/sendMessage`,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload)
            }
        }, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    if (res.statusCode >= 200 && res.statusCode < 300 && parsed.ok) {
                        resolve(parsed);
                    } else {
                        reject(new Error(parsed.description || `HTTP ${res.statusCode}`));
                    }
                } catch (e) {
                    reject(new Error(`Invalid JSON response: ${data}`));
                }
            });
        });

        req.on('error', reject);
        req.write(payload);
        req.end();
    });
}

async function main() {
    const isDryRun = process.argv.includes('--dry-run');
    const vnToday = getVietnamDate(0);
    const vnTomorrow = getVietnamDate(1);
    const scheduleData = loadScheduleData();

    let mode = (process.env.NOTIFY_MODE || 'auto').toLowerCase();
    if (mode === 'auto') {
        mode = vnToday.hour >= 15 ? 'evening' : 'morning';
    }

    // Nếu job tối (evening) bị GitHub Actions delay qua nửa đêm (00h-05h sáng hôm sau),
    // thì "ngày mai" của tối hôm qua chính là vnToday hiện tại.
    const targetDate = (mode === 'evening')
        ? (vnToday.hour < 6 ? vnToday : vnTomorrow)
        : vnToday;
    const heading = mode === 'evening' ? '🌙 NHẮC TRƯỚC LỊCH NGÀY MAI:' : '🌅 LỊCH HÔM NAY:';

    let message = formatTelegramDigest(targetDate, scheduleData, heading);

    if (!message && process.env.FORCE_SEND === 'true') {
        const { lunarStr } = getEventsForDate(targetDate, scheduleData);
        message = `<b>${heading} ${DAY_NAMES[targetDate.dow]}, ${targetDate.vnFormatted}</b>\n🌙 Âm lịch: <i>${lunarStr}</i>\n────────────────────\n✨ Không có lịch đặc biệt (Phóng Sanh / Sám Hối / Dạy Học).\n\n🔗 <a href="https://otispham.github.io/calender/">Mở Lịch Cá Nhân</a>`;
    }

    if (!message) {
        console.log(`[${mode}] ${targetDate.iso}: Không có sự kiện nào cần thông báo.`);
        return;
    }

    if (isDryRun) {
        console.log('=== DRY RUN TELEGRAM MESSAGE ===');
        console.log(message);
        return;
    }

    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();

    if (!botToken || !chatId) {
        console.log('⚠️ Chưa cấu hình Secrets TELEGRAM_BOT_TOKEN hoặc TELEGRAM_CHAT_ID trên GitHub. Bỏ qua bước gửi.');
        return;
    }

    await sendTelegram(botToken, chatId, message);
    console.log(`✅ Đã gửi thông báo Telegram (${mode}) cho ngày ${targetDate.iso}!`);
}

main().catch(err => {
    console.error('❌ Lỗi gửi thông báo Telegram:', err.message);
    process.exit(1);
});
