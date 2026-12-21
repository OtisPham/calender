/**
 * Automated Telegram -> data/schedule.json Sync Script (GitHub Actions)
 * Polls Telegram getUpdates for messages from TELEGRAM_CHAT_ID, parses Trial / 14-week courses / Personal events,
 * checks 30-min buffer conflicts & Lunar calendar, saves to data/schedule.json, and replies on Telegram.
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const AmLich = require('../amlich.js');
const { generateICS } = require('./generate-ics.js');

const DAY_NAMES = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

function escapeHTML(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function timeToMinutes(timeStr) {
    if (!timeStr) return 0;
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + m;
}

function calculateDurationHours(startTime, endTime) {
    const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
    return diff > 0 ? diff / 60 : 0;
}

function formatCurrency(amount) {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);
}

function formatDateVN(isoDate) {
    if (!isoDate) return '';
    const [y, m, d] = isoDate.split('-');
    return `${d}/${m}/${y}`;
}

function getVietnamNow() {
    const nowUtc = new Date();
    return new Date(nowUtc.getTime() + 7 * 60 * 60 * 1000);
}

function formatDateISOFromVN(vnDate) {
    const y = vnDate.getUTCFullYear();
    const m = String(vnDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(vnDate.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function resolveMindXBranch(rawText) {
    const upper = rawText.toUpperCase();
    if (upper.includes('39HTLO') || upper.includes('HẢI THƯỢNG')) return 'MindX Hải Thượng Lãn Ông (39HTLO)';
    if (upper.includes('490PTB') || upper.includes('PHÚ MỸ HƯNG')) return 'MindX Phú Mỹ Hưng (490PTB)';
    if (upper.includes('6183/2') || upper.includes('3 THÁNG 2') || upper.includes('3/2')) return 'MindX Đường 3 Tháng 2 (6183/2)';
    if (upper.includes('165-167NTT') || upper.includes('165NTT') || upper.includes('HIM LAM')) return 'MindX Him Lam (165-167NTT)';
    if (upper.includes('343PNL') || upper.includes('PHẠM NGŨ LÃO')) return 'MindX Phạm Ngũ Lão (343PNL)';
    if (upper.includes('ONLINE') || upper.includes('ZOOM') || upper.includes('MEET')) return 'MindX Online';
    return null;
}

function parseTelegramCommandToEvent(rawText) {
    if (!rawText || typeof rawText !== 'string') return null;
    const text = rawText.trim();
    if (!text || text.startsWith('/start') || text.startsWith('/help')) return null;

    let dateStr = null;
    const fullDateMatch = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/);
    const shortDateMatch = text.match(/\b(\d{1,2})\/(\d{1,2})(?!\/\d)\b/);
    const vnNow = getVietnamNow();

    if (fullDateMatch) {
        const d = Number(fullDateMatch[1]);
        const m = Number(fullDateMatch[2]);
        const y = Number(fullDateMatch[3]);
        if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
            dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
    } else if (shortDateMatch) {
        const d = Number(shortDateMatch[1]);
        const m = Number(shortDateMatch[2]);
        if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
            dateStr = `${vnNow.getUTCFullYear()}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
    } else if (/ngày mai|ngay mai|mai\b/i.test(text)) {
        const tmr = new Date(vnNow.getTime() + 24 * 60 * 60 * 1000);
        dateStr = formatDateISOFromVN(tmr);
    } else if (/hôm nay|hom nay/i.test(text)) {
        dateStr = formatDateISOFromVN(vnNow);
    }

    const timeRangeMatch = text.match(/(\d{1,2})[:hH](\d{2})?\s*[-–đến]+\s*(\d{1,2})(?:[:hH](\d{2})?)?/);
    if (!dateStr || !timeRangeMatch) return null;

    const sH = String(Number(timeRangeMatch[1])).padStart(2, '0');
    const sM = timeRangeMatch[2] ? timeRangeMatch[2] : '00';
    const eH = String(Number(timeRangeMatch[3])).padStart(2, '0');
    const eM = timeRangeMatch[4] ? timeRangeMatch[4] : '00';
    const startTime = `${sH}:${sM}`;
    const endTime = `${eH}:${eM}`;
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) return null;

    const lower = text.toLowerCase();
    const isTrial = /\btrial\b|trải nghiệm|trai nghiem/i.test(lower);
    const isCourse = /^(thêm|them|tạo|tao)?\s*(lớp|lop|khóa|khoa)\b|\b(14\s*tuần|lec|ta)\b/i.test(lower) && !isTrial;

    const branch = resolveMindXBranch(text) || 'MindX Hải Thượng Lãn Ông (39HTLO)';
    const hsMatch = text.match(/(\d+)\s*(?:hs|học sinh|hoc sinh|hv|học viên|hoc vien)/i);
    const studentCount = hsMatch ? Math.max(1, Number(hsMatch[1])) : (isTrial ? 1 : 6);
    const role = /\bTA\b/i.test(text) ? 'TA' : 'LEC';

    let title = '';
    if (text.includes('|')) {
        title = text.split('|')[0].trim();
    } else {
        title = text
            .replace(fullDateMatch ? fullDateMatch[0] : '', '')
            .replace(shortDateMatch ? shortDateMatch[0] : '', '')
            .replace(timeRangeMatch[0], '')
            .replace(/(\d+)\s*(?:hs|học sinh|hoc sinh|hv|học viên|hoc vien)/gi, '')
            .replace(/\b(39HTLO|490PTB|6183\/2|165-167NTT|165NTT|343PNL|LEC|TA|ngày mai|ngay mai|hôm nay|hom nay)\b/gi, '')
            .replace(/^(thêm|them|tạo|tao)\s*(buổi|buoi|ca|lớp|lop)?\s*/i, '')
            .replace(/^(sự kiện|su kien|sk)\s*:?\s*/i, '')
            .replace(/[,;]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }
    if (!title) {
        title = isTrial ? 'Ca Trải Nghiệm (Trial)' : isCourse ? 'Lớp Học Mới' : 'Sự kiện cá nhân';
    }

    if (isTrial) {
        let trialType = 'offline_normal';
        if (branch === 'MindX Online') {
            if (/hủy|huy/i.test(lower)) trialType = 'online_cancel_40k';
            else if (studentCount <= 1) trialType = 'online_1hs_40k';
            else if (studentCount === 2) trialType = 'online_2hs_60k';
            else trialType = 'online_3hs_80k';
        } else if (/hủy|huy/i.test(lower)) {
            trialType = /3h|đủ ca/i.test(lower) ? 'offline_cancel_full_80k' : 'offline_cancel_arrived_50k';
        }
        return { kind: 'trial', title, branch, date: dateStr, startTime, endTime, studentCount, trialType };
    }

    if (isCourse) {
        return { kind: 'course', title, branch, startDate: dateStr, startTime, endTime, studentCount, role };
    }

    return { kind: 'personal', title, date: dateStr, startTime, endTime };
}

function calculateSessionSalary(sess, hourlyRate = 70000) {
    const durationHours = calculateDurationHours(sess.startTime, sess.endTime);
    const studentCount = Number(sess.studentCount) || 1;
    if (sess.jobType === 'trial') {
        const ts = Number(sess.trialStudents) || studentCount;
        const map = {
            offline_normal: { salary: 80000 + 30000 * ts, noteDesc: `Trải nghiệm Offline (${ts} HS: 80k + 30k*${ts})` },
            offline_cancel_arrived_50k: { salary: 50000, noteDesc: 'Trải nghiệm Offline hủy: Đã đến trực 30p (50.000đ)' },
            offline_cancel_full_80k: { salary: 80000, noteDesc: 'Trải nghiệm Offline hủy: Trực đủ 3h (80.000đ)' },
            offline_cancel_none: { salary: 0, noteDesc: 'Trải nghiệm Offline hủy: Chưa đến (0đ)' },
            online_1hs_40k: { salary: 40000, noteDesc: 'Trải nghiệm Online (1 HS: 40.000đ)' },
            online_2hs_60k: { salary: 60000, noteDesc: 'Trải nghiệm Online (2 HS: 60.000đ)' },
            online_3hs_80k: { salary: 80000, noteDesc: 'Trải nghiệm Online (3 HS: 80.000đ)' },
            online_cancel_40k: { salary: 40000, noteDesc: 'Trải nghiệm Online hủy sát giờ (40.000đ)' }
        };
        const res = map[sess.trialType || 'offline_normal'] || { salary: 50000, noteDesc: 'Ca trải nghiệm' };
        return { salary: res.salary, durationHours, hourlyRate, ratePercent: null, noteDesc: res.noteDesc, isTrial: true };
    }
    const ratePercent = sess.role === 'TA' ? 75 : (studentCount === 1 || studentCount > 3 ? 100 : 75);
    const salary = Math.round((ratePercent / 100) * hourlyRate * durationHours);
    return {
        salary,
        durationHours,
        hourlyRate,
        ratePercent,
        noteDesc: `${sess.role === 'TA' ? 'Trợ giảng TA' : 'Giảng viên LEC'} (${ratePercent}%)`,
        isTrial: false
    };
}

function checkPairConflict(eventA, eventB) {
    const sA = timeToMinutes(eventA.startTime);
    const eA = timeToMinutes(eventA.endTime);
    const sB = timeToMinutes(eventB.startTime);
    const eB = timeToMinutes(eventB.endTime);
    if (sA < eB + 30 && sB < eA + 30) {
        return { conflictingWith: eventB };
    }
    return null;
}

function getAllEventsForDate(dateStr, schedule) {
    const [y, m] = dateStr.split('-').map(Number);
    const list = AmLich.getLunarEventsForSolarMonth(y, m).filter(e => e.date === dateStr);
    schedule.sessions.forEach(s => { if (s.date === dateStr) list.push(s); });
    schedule.personalEvents.forEach(p => { if (p.date === dateStr) list.push(p); });
    return list;
}

function telegramApi(botToken, method, payload = null) {
    return new Promise((resolve, reject) => {
        const body = payload ? JSON.stringify(payload) : null;
        const headers = {};
        if (body) {
            headers['Content-Type'] = 'application/json';
            headers['Content-Length'] = Buffer.byteLength(body);
        }
        const req = https.request({
            hostname: 'api.telegram.org',
            path: `/bot${encodeURIComponent(botToken)}/${method}`,
            method: body ? 'POST' : 'GET',
            headers
        }, (res) => {
            let raw = '';
            res.on('data', c => raw += c);
            res.on('end', () => {
                try {
                    resolve(JSON.parse(raw));
                } catch (e) {
                    reject(e);
                }
            });
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

async function main() {
    const isDryRun = process.argv.includes('--dry-run');
    if (isDryRun) {
        const sample = 'Thêm buổi Trial Scratch,19/12/2026,14:00-17:00, 39HTLO,2HS';
        console.log('Dry-run parse:', JSON.stringify(parseTelegramCommandToEvent(sample)));
        return;
    }

    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const expectedChatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
    if (!botToken || !expectedChatId) {
        console.log('⚠️ Chưa cấu hình TELEGRAM_BOT_TOKEN hoặc TELEGRAM_CHAT_ID. Bỏ qua.');
        return;
    }

    const schedulePath = path.join(__dirname, '..', 'data', 'schedule.json');
    let schedule = { updatedAt: new Date().toISOString(), courses: [], sessions: [], personalEvents: [] };
    if (fs.existsSync(schedulePath)) {
        try {
            const parsed = JSON.parse(fs.readFileSync(schedulePath, 'utf8'));
            schedule = {
                updatedAt: parsed.updatedAt || new Date().toISOString(),
                courses: Array.isArray(parsed.courses) ? parsed.courses : [],
                sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
                personalEvents: Array.isArray(parsed.personalEvents) ? parsed.personalEvents : []
            };
        } catch (e) {
            console.warn('Lỗi đọc schedule.json, khởi tạo mới:', e.message);
        }
    }

    const updRes = await telegramApi(botToken, 'getUpdates?limit=30');
    if (!updRes.ok || !Array.isArray(updRes.result)) {
        console.log('Không lấy được getUpdates:', updRes.description);
        return;
    }

    let maxUpdateId = 0;
    let changed = false;

    for (const upd of updRes.result) {
        if (upd.update_id > maxUpdateId) maxUpdateId = upd.update_id;
        const msg = upd.message;
        if (!msg || !msg.text) continue;
        if (String(msg.chat.id) !== expectedChatId) continue;

        const parsed = parseTelegramCommandToEvent(msg.text);
        if (!parsed) continue;

        if (parsed.kind === 'trial') {
            const [y, m, d] = parsed.date.split('-').map(Number);
            const lunar = AmLich.convertSolar2Lunar(d, m, y, 7.0);
            const candidate = {
                id: `trial-${Date.now()}-${upd.update_id}`,
                courseId: null,
                isSingleSession: true,
                courseTitle: parsed.title,
                title: parsed.title,
                branch: parsed.branch,
                location: parsed.branch,
                date: parsed.date,
                startTime: parsed.startTime,
                endTime: parsed.endTime,
                role: 'LEC',
                jobType: 'trial',
                trialType: parsed.trialType,
                trialStudents: parsed.studentCount,
                studentCount: parsed.studentCount,
                note: 'Tạo tự động từ Telegram',
                lunarDay: lunar[0],
                lunarMonth: lunar[1],
                lunarYear: lunar[2],
                isLeap: lunar[3],
                lunarDesc: `${lunar[0]}/${lunar[1]} ÂL`,
                status: 'safe',
                statusMessage: 'Lịch học an toàn',
                createdAt: new Date().toISOString()
            };

            const existing = getAllEventsForDate(parsed.date, schedule);
            const conflict = existing.map(ev => checkPairConflict(candidate, ev)).find(Boolean);
            if (conflict) {
                await telegramApi(botToken, 'sendMessage', {
                    chat_id: expectedChatId,
                    parse_mode: 'HTML',
                    text: `⚠️ <b>Không thể thêm Trial "${escapeHTML(parsed.title)}"</b> (${formatDateVN(parsed.date)} ${parsed.startTime}-${parsed.endTime}) vì vi phạm đệm 30 phút với: <i>${escapeHTML(conflict.conflictingWith.title)}</i>`
                });
                continue;
            }

            candidate.salaryInfo = calculateSessionSalary(candidate, 70000);
            schedule.sessions.push(candidate);
            changed = true;

            await telegramApi(botToken, 'sendMessage', {
                chat_id: expectedChatId,
                parse_mode: 'HTML',
                text: `🎯 <b>Đã tự động lưu Buổi Trial (không cần mở máy)!</b>\n• Ca: <b>${escapeHTML(parsed.title)}</b>\n• Ngày: ${formatDateVN(parsed.date)} (${parsed.startTime} - ${parsed.endTime})\n• Chi nhánh: 🏢 ${escapeHTML(parsed.branch)}\n• Cộng vào lương: 💰 <b>${formatCurrency(candidate.salaryInfo.salary)}</b>\n\n🔗 <a href="https://otispham.github.io/calender/">Xem trên Web</a>`
            });
        } else if (parsed.kind === 'course') {
            const [sy, sm, sd] = parsed.startDate.split('-').map(Number);
            const startObj = new Date(Date.UTC(sy, sm - 1, sd));
            const courseId = `course-${Date.now()}-${upd.update_id}`;
            const totalWeeks = parsed.role === 'TA' ? 13 : 14;
            const course = {
                id: courseId,
                title: parsed.title,
                branch: parsed.branch,
                studentCount: parsed.studentCount,
                startDate: parsed.startDate,
                dayOfWeek: startObj.getUTCDay(),
                startTime: parsed.startTime,
                endTime: parsed.endTime,
                location: parsed.branch,
                note: 'Tạo tự động từ Telegram',
                role: parsed.role,
                jobType: 'regular',
                startWeek: 1,
                weeksCount: totalWeeks,
                createdAt: new Date().toISOString()
            };

            let totalSalary = 0;
            for (let w = 1; w <= totalWeeks; w++) {
                const sDate = new Date(startObj.getTime() + (w - 1) * 7 * 24 * 60 * 60 * 1000);
                const dStr = formatDateISOFromVN(sDate);
                const [y, m, d] = dStr.split('-').map(Number);
                const lunar = AmLich.convertSolar2Lunar(d, m, y, 7.0);
                const sess = {
                    id: `${courseId}-w${w}`,
                    courseId,
                    courseTitle: parsed.title,
                    branch: parsed.branch,
                    studentCount: parsed.studentCount,
                    weekNumber: w,
                    totalWeeks,
                    title: `${parsed.title} (Tuần ${w}/${totalWeeks})`,
                    date: dStr,
                    startTime: parsed.startTime,
                    endTime: parsed.endTime,
                    location: parsed.branch,
                    note: 'Tạo tự động từ Telegram',
                    role: parsed.role,
                    jobType: 'regular',
                    lunarDay: lunar[0],
                    lunarMonth: lunar[1],
                    lunarYear: lunar[2],
                    isLeap: lunar[3],
                    lunarDesc: `${lunar[0]}/${lunar[1]} ÂL`,
                    status: 'safe',
                    statusMessage: 'Lịch học an toàn'
                };
                sess.salaryInfo = calculateSessionSalary(sess, 70000);
                totalSalary += sess.salaryInfo.salary;
                schedule.sessions.push(sess);
            }
            schedule.courses.push(course);
            changed = true;

            await telegramApi(botToken, 'sendMessage', {
                chat_id: expectedChatId,
                parse_mode: 'HTML',
                text: `📚 <b>Đã tự động lưu Lớp Mới 14 tuần (không cần mở máy)!</b>\n• Lớp: <b>${escapeHTML(parsed.title)}</b>\n• Khai giảng: ${DAY_NAMES[course.dayOfWeek]}, ${formatDateVN(parsed.startDate)} (${parsed.startTime} - ${parsed.endTime})\n• Chi nhánh: 🏢 ${escapeHTML(parsed.branch)}\n• Dự toán 14 tuần: 💰 <b>${formatCurrency(totalSalary)}</b>\n\n🔗 <a href="https://otispham.github.io/calender/">Xem trên Web</a>`
            });
        } else if (parsed.kind === 'personal') {
            const candidate = {
                id: `evt-${Date.now()}-${upd.update_id}`,
                title: parsed.title,
                date: parsed.date,
                startTime: parsed.startTime,
                endTime: parsed.endTime,
                location: '',
                note: 'Tạo tự động từ Telegram',
                createdAt: new Date().toISOString()
            };
            const existing = getAllEventsForDate(parsed.date, schedule);
            const conflict = existing.map(ev => checkPairConflict(candidate, ev)).find(Boolean);
            if (conflict) {
                await telegramApi(botToken, 'sendMessage', {
                    chat_id: expectedChatId,
                    parse_mode: 'HTML',
                    text: `⚠️ <b>Không thể thêm sự kiện "${escapeHTML(parsed.title)}"</b> (${formatDateVN(parsed.date)} ${parsed.startTime}-${parsed.endTime}) vì vi phạm đệm 30 phút với: <i>${escapeHTML(conflict.conflictingWith.title)}</i>`
                });
                continue;
            }
            schedule.personalEvents.push(candidate);
            changed = true;

            await telegramApi(botToken, 'sendMessage', {
                chat_id: expectedChatId,
                parse_mode: 'HTML',
                text: `📌 <b>Đã tự động lưu Sự Kiện Cá Nhân (không cần mở máy)!</b>\n• Tên: <b>${escapeHTML(parsed.title)}</b>\n• Thời gian: ${formatDateVN(parsed.date)} (${parsed.startTime} - ${parsed.endTime})`
            });
        }
    }

    if (maxUpdateId > 0) {
        await telegramApi(botToken, `getUpdates?offset=${maxUpdateId + 1}&limit=1`);
    }

    if (changed) {
        schedule.updatedAt = new Date().toISOString();
        fs.mkdirSync(path.dirname(schedulePath), { recursive: true });
        fs.writeFileSync(schedulePath, JSON.stringify(schedule, null, 2), 'utf8');
        generateICS();
        console.log('✅ Đã cập nhật data/schedule.json và data/calendar.ics từ tin nhắn Telegram!');
    } else {
        console.log('ℹ️ Không có tin nhắn tạo lịch mới.');
    }
}

main().catch(err => {
    console.error('❌ Lỗi telegram-sync:', err.message);
    process.exit(1);
});
