/**
 * Lịch Cá Nhân Tích Hợp Lịch Âm, Lịch Dạy Học & Tính Lương MindX (Rank T0)
 * Logic chính của ứng dụng Single Page Application (PWA)
 */

// =========================================================================
// 1. STATE & STORAGE MANAGEMENT
// =========================================================================

const STORAGE_KEYS = {
    COURSES: 'amlich_teaching_courses',
    SESSIONS: 'amlich_teaching_sessions',
    PERSONAL: 'amlich_personal_events',
    FILTERS: 'amlich_calendar_filters',
    SALARY: 'amlich_salary_settings',
    TELEGRAM: 'amlich_telegram_settings',
    TIME_PRESETS: 'amlich_custom_time_presets'
};

const state = {
    currentDate: new Date(),
    selectedDate: null,
    viewMode: 'month', // 'month' | 'week' | 'teach' | 'salary' | 'agenda'
    courses: [],
    sessions: [],
    personalEvents: [],
    filters: {
        phongSanh: true,
        samHoi: true,
        teaching: true,
        personal: true
    },
    salarySettings: {
        rank: 'T0',
        hourlyRate: 70000 // Mặc định Rank T0 MindX: 70.000đ/giờ
    },
    telegramSettings: {
        botToken: '',
        chatId: '',
        autoOnCreate: true,
        autoDailyOnOpen: false,
        autoSyncCommands: true,
        lastDailySentDate: '',
        lastUpdateId: 0
    },
    customTimePresets: [],
    deferredPrompt: null
};

function initStorage() {
    try {
        state.courses = JSON.parse(localStorage.getItem(STORAGE_KEYS.COURSES)) || [];
        state.sessions = JSON.parse(localStorage.getItem(STORAGE_KEYS.SESSIONS)) || [];
        state.personalEvents = JSON.parse(localStorage.getItem(STORAGE_KEYS.PERSONAL)) || [];
        
        // Tự động dọn dẹp các sự kiện cũ trong LocalStorage nếu có lỡ lưu sự kiện Phóng sanh không chuẩn
        let cleaned = false;
        if (Array.isArray(state.personalEvents)) {
            const beforeLen = state.personalEvents.length;
            state.personalEvents = state.personalEvents.filter(p => {
                if (p.type === 'phong_sanh' || (p.title && p.title.toLowerCase().includes('phóng sanh'))) {
                    return false;
                }
                return true;
            });
            if (state.personalEvents.length !== beforeLen) cleaned = true;
        }
        if (Array.isArray(state.sessions)) {
            const beforeLen = state.sessions.length;
            state.sessions = state.sessions.filter(s => {
                if (s.type === 'phong_sanh' || (s.title && s.title.toLowerCase().includes('phóng sanh'))) {
                    return false;
                }
                return true;
            });
            if (state.sessions.length !== beforeLen) cleaned = true;
        }
        if (cleaned) {
            localStorage.setItem(STORAGE_KEYS.PERSONAL, JSON.stringify(state.personalEvents));
            localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(state.sessions));
        }

        const savedFilters = JSON.parse(localStorage.getItem(STORAGE_KEYS.FILTERS));
        if (savedFilters) {
            state.filters = { ...state.filters, ...savedFilters };
        }

        const savedSalary = JSON.parse(localStorage.getItem(STORAGE_KEYS.SALARY));
        if (savedSalary) {
            state.salarySettings = { ...state.salarySettings, ...savedSalary };
        }

        const savedTelegram = JSON.parse(localStorage.getItem(STORAGE_KEYS.TELEGRAM));
        if (savedTelegram) {
            state.telegramSettings = { ...state.telegramSettings, ...savedTelegram };
        }

        const savedPresets = JSON.parse(localStorage.getItem(STORAGE_KEYS.TIME_PRESETS));
        if (Array.isArray(savedPresets)) {
            state.customTimePresets = savedPresets;
        }

        if (!localStorage.getItem('seed_trial_20261227_long')) {
            const existsLong = state.sessions.some(s => s.id === 'trial-seed-20261227-long');
            if (!existsLong) {
                const seedTrial = {
                    id: 'trial-seed-20261227-long',
                    courseId: null,
                    isSingleSession: true,
                    courseTitle: 'Trial Online - Bé Long (Lớp 6)',
                    title: 'Trial Online - Bé Long (Lớp 6)',
                    branch: 'MindX Online',
                    location: 'MindX Online',
                    date: '2026-12-27',
                    startTime: '12:00',
                    endTime: '13:30',
                    role: 'LEC',
                    jobType: 'trial',
                    trialType: 'online_per_student_40k',
                    trialStudents: 1,
                    studentCount: 1,
                    note: '1 bé Long - Lớp 6 (40.000đ)',
                    status: 'safe',
                    createdAt: '2026-12-27T12:22:08+07:00'
                };
                seedTrial.salaryInfo = calculateSessionSalary(seedTrial, state.salarySettings.hourlyRate);
                state.sessions.push(seedTrial);
                localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(state.sessions));
            }
            localStorage.setItem('seed_trial_20261227_long', '1');
        }
    } catch (e) {
        console.error('Lỗi khi đọc LocalStorage:', e);
    }
}

function saveStorage() {
    try {
        localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(state.courses));
        localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(state.sessions));
        localStorage.setItem(STORAGE_KEYS.PERSONAL, JSON.stringify(state.personalEvents));
        localStorage.setItem(STORAGE_KEYS.FILTERS, JSON.stringify(state.filters));
        localStorage.setItem(STORAGE_KEYS.SALARY, JSON.stringify(state.salarySettings));
        localStorage.setItem(STORAGE_KEYS.TELEGRAM, JSON.stringify(state.telegramSettings));
        localStorage.setItem(STORAGE_KEYS.TIME_PRESETS, JSON.stringify(state.customTimePresets));
    } catch (e) {
        console.error('Lỗi khi ghi LocalStorage:', e);
    }
}

// =========================================================================
// 2. HELPER FUNCTIONS & DATE UTILS
// =========================================================================

function timeToMinutes(timeStr) {
    if (!timeStr) return 0;
    const parts = timeStr.split(':').map(Number);
    return parts[0] * 60 + parts[1];
}

function minutesToTime(minutes) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

function calculateDurationHours(startTime, endTime) {
    const sMin = timeToMinutes(startTime);
    const eMin = timeToMinutes(endTime);
    if (eMin <= sMin) return 0;
    return (eMin - sMin) / 60;
}

function formatCurrency(amount) {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
}

function formatCurrencyShort(amount) {
    if (amount >= 1000000) {
        return (amount / 1000000).toFixed(2).replace(/\.00$/, '') + ' tr';
    }
    if (amount >= 1000) {
        return (amount / 1000).toFixed(0) + 'k';
    }
    return amount + 'đ';
}

function formatDateISO(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function parseDateISO(dateStr) {
    const parts = dateStr.split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
}

function formatDateVN(dateStr) {
    const parts = dateStr.split('-');
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const DAY_NAMES = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

function getDayOfWeekName(date) {
    return DAY_NAMES[date.getDay()];
}

// =========================================================================
// 3. LOGIC TÍNH LƯƠNG MINDX (QUY CHẾ 3 ẢNH & RANK T0)
// =========================================================================

function calculateSessionSalary(session, hourlyRate) {
    if (!hourlyRate) hourlyRate = state.salarySettings.hourlyRate || 70000;
    const durationHours = calculateDurationHours(session.startTime, session.endTime);
    
    const role = session.role || 'LEC';
    const jobType = session.jobType || 'regular';
    const studentCount = Number(session.studentCount) || 1;
    let classModel = session.classModel;

    // Tự động suy luận classModel từ studentCount nếu chưa chọn
    if (!classModel) {
        if (studentCount === 1) classModel = 'model_1x';
        else if (studentCount <= 3) classModel = 'standard_le3';
        else classModel = 'standard_gt3';
    }

    const trialType = session.trialType || 'offline_normal';
    const trialStudents = Number(session.trialStudents) || studentCount || 1;

    let salary = 0;
    let ratePercent = 100;
    let noteDesc = '';

    if (jobType === 'trial') {
        switch (trialType) {
            case 'offline_normal':
                salary = 80000 + 30000 * trialStudents;
                noteDesc = `Trải nghiệm Offline (${trialStudents} HS: 80k + 30k*${trialStudents})`;
                break;
            case 'online_per_student_40k':
                salary = 40000 * trialStudents;
                noteDesc = `Trải nghiệm Online (${trialStudents} bé: 40k×${trialStudents})`;
                break;
            case 'offline_cancel_none':
                salary = 0;
                noteDesc = 'Trải nghiệm Offline hủy: GV chưa đến (0đ)';
                break;
            case 'offline_cancel_arrived_50k':
                salary = 50000;
                noteDesc = 'Trải nghiệm Offline hủy: GV đã đến trực 30p (50.000đ)';
                break;
            case 'offline_cancel_full_80k':
                salary = 80000;
                noteDesc = 'Trải nghiệm Offline hủy: Trực đủ 3h (80.000đ)';
                break;
            case 'online_1hs_40k':
                salary = 40000;
                noteDesc = 'Trải nghiệm Online (1 HS: 40.000đ)';
                break;
            case 'online_2hs_60k':
                salary = 60000;
                noteDesc = 'Trải nghiệm Online (2 HS: 60.000đ)';
                break;
            case 'online_3hs_80k':
                salary = 80000;
                noteDesc = 'Trải nghiệm Online (3 HS: 80.000đ)';
                break;
            case 'online_cancel_40k':
                salary = 40000;
                noteDesc = 'Trải nghiệm Online hủy sát giờ (40.000đ)';
                break;
            default:
                salary = 50000;
                noteDesc = 'Ca trải nghiệm';
        }
        return {
            salary: Math.round(salary),
            durationHours,
            hourlyRate,
            ratePercent: null,
            noteDesc,
            isTrial: true
        };
    }

    if (jobType === 'makeup') {
        if (studentCount <= 3 || classModel === 'standard_le3') {
            ratePercent = 75;
            noteDesc = `Dạy bù (Sĩ số ${studentCount} HS ≤ 3: 75% lương)`;
        } else {
            ratePercent = 100;
            noteDesc = `Dạy bù (Sĩ số ${studentCount} HS > 3: 100% lương)`;
        }
        salary = (ratePercent / 100) * hourlyRate * durationHours;
        return {
            salary: Math.round(salary),
            durationHours,
            hourlyRate,
            ratePercent,
            noteDesc,
            isTrial: false
        };
    }

    // LỚP HỌC CHÍNH THỨC HOẶC DẠY THAY (1 BUỔI ĐƠN)
    const prefix = jobType === 'single' ? 'Dạy thay (1 buổi) - ' : '';
    if (role === 'TA') {
        ratePercent = 75;
        noteDesc = `${prefix}Trợ giảng TA (75% lương theo giờ)`;
    } else {
        if (classModel === 'model_1x' || studentCount === 1) {
            ratePercent = 100;
            noteDesc = `${prefix}Giảng viên LEC - Lớp kèm 1-1, 1-2, 1-3 (100% lương)`;
        } else if (studentCount <= 3 || classModel === 'standard_le3') {
            ratePercent = 75;
            noteDesc = `${prefix}Giảng viên LEC - Sĩ số ${studentCount} HS ≤ 3 (thiếu sĩ số: 75%)`;
        } else {
            ratePercent = 100;
            noteDesc = `${prefix}Giảng viên LEC - Sĩ số ${studentCount} HS > 3 (100% lương)`;
        }
    }

    salary = (ratePercent / 100) * hourlyRate * durationHours;
    return {
        salary: Math.round(salary),
        durationHours,
        hourlyRate,
        ratePercent,
        noteDesc,
        isTrial: false
    };
}

function getMonthlySalarySummary(year, month) {
    const sessions = state.sessions.filter(sess => {
        const parts = sess.date.split('-').map(Number);
        return parts[0] === year && parts[1] === month;
    });

    let totalSalary = 0;
    let totalHours = 0;
    let totalSessions = sessions.length;
    let lecCount = 0;
    let taCount = 0;
    let trialCount = 0;
    let makeupCount = 0;

    const detailedSessions = sessions.map(sess => {
        const cal = calculateSessionSalary(sess, state.salarySettings.hourlyRate);
        totalSalary += cal.salary;
        totalHours += cal.durationHours;

        if (sess.jobType === 'trial') trialCount++;
        else if (sess.jobType === 'makeup') makeupCount++;
        else if (sess.role === 'TA') taCount++;
        else lecCount++;

        return {
            ...sess,
            salaryCalculation: cal
        };
    });

    detailedSessions.sort((a, b) => a.date.localeCompare(b.date));

    return {
        year,
        month,
        totalSalary,
        totalHours,
        totalSessions,
        lecCount,
        taCount,
        trialCount,
        makeupCount,
        sessions: detailedSessions
    };
}

// =========================================================================
// 4. CORE LOGIC: QUY TẮC ĐỆM 30 PHÚT & KIỂM TRA XUNG ĐỘT
// =========================================================================

function checkPairConflict(eventA, eventB) {
    const sA = timeToMinutes(eventA.startTime);
    const eA = timeToMinutes(eventA.endTime);
    const sB = timeToMinutes(eventB.startTime);
    const eB = timeToMinutes(eventB.endTime);

    const hasConflict = (sA < eB + 30) && (sB < eA + 30);
    if (!hasConflict) return null;

    const isDirectOverlap = (sA < eB) && (sB < eA);
    let gap = 0;
    let description = '';

    if (isDirectOverlap) {
        description = `Trùng giờ trực tiếp (${eventA.startTime} - ${eventA.endTime} và ${eventB.startTime} - ${eventB.endTime})`;
    } else if (sB >= eA) {
        gap = sB - eA;
        description = `Chỉ cách nhau ${gap} phút (kết thúc lúc ${eventA.endTime}, bắt đầu lúc ${eventB.startTime}). Yêu cầu cách tối thiểu 30 phút!`;
    } else {
        gap = sA - eB;
        description = `Chỉ cách nhau ${gap} phút (kết thúc lúc ${eventB.endTime}, bắt đầu lúc ${eventA.startTime}). Yêu cầu cách tối thiểu 30 phút!`;
    }

    return {
        hasConflict: true,
        isDirectOverlap,
        gap,
        description,
        eventA,
        eventB
    };
}

function validateEventConflicts(candidate, otherEventsInDay, ignoreId = null) {
    const conflicts = [];
    for (const ev of otherEventsInDay) {
        if (ignoreId && ev.id === ignoreId) continue;
        if (ev.date !== candidate.date) continue;

        const conflict = checkPairConflict(candidate, ev);
        if (conflict) {
            conflicts.push({
                conflictingWith: ev,
                isDirectOverlap: conflict.isDirectOverlap,
                gap: conflict.gap,
                description: conflict.description
            });
        }
    }
    return conflicts;
}

// =========================================================================
// 5. RETRIEVE ALL EVENTS
// =========================================================================

function getEventsForMonth(year, month) {
    const events = [];

    // 1. Lấy sự kiện Âm lịch
    if (window.AmLich && window.AmLich.getLunarEventsForSolarMonth) {
        const lunarEvts = window.AmLich.getLunarEventsForSolarMonth(year, month);
        lunarEvts.forEach(ev => {
            if (ev.type === 'phong_sanh' && state.filters.phongSanh) {
                events.push(ev);
            } else if (ev.type === 'sam_hoi' && state.filters.samHoi) {
                events.push(ev);
            }
        });
    }

    // 2. Lấy các buổi dạy học kèm tiền lương
    if (state.filters.teaching) {
        state.sessions.forEach(sess => {
            const parts = sess.date.split('-').map(Number);
            if (parts[0] === year && parts[1] === month) {
                const cal = calculateSessionSalary(sess, state.salarySettings.hourlyRate);
                events.push({
                    ...sess,
                    category: 'teaching',
                    salaryInfo: cal
                });
            }
        });
    }

    // 3. Lấy sự kiện cá nhân
    if (state.filters.personal) {
        state.personalEvents.forEach(p => {
            const parts = p.date.split('-').map(Number);
            if (parts[0] === year && parts[1] === month) {
                events.push({
                    ...p,
                    category: 'personal'
                });
            }
        });
    }

    return events;
}

function getAllRawEventsForDate(dateStr) {
    const parts = dateStr.split('-').map(Number);
    const y = parts[0], m = parts[1], d = parts[2];
    const rawEvents = [];
    const dateObj = new Date(y, m - 1, d);

    if (window.AmLich && window.AmLich.convertSolar2Lunar) {
        const lunar = window.AmLich.convertSolar2Lunar(d, m, y, 7.0);
        const lDay = lunar[0], lMonth = lunar[1], lYear = lunar[2], lLeap = lunar[3];
        const leapStr = lLeap === 1 ? ' (Nhuận)' : '';
        const totalLunarDays = window.AmLich.getDaysInLunarMonth(lMonth, lYear, lLeap);

        // 14 ÂL: SÁM HỐI (16:00 - 20:00)
        if (lDay === 14) {
            rawEvents.push({
                id: `lunar-sh-14-${dateStr}`,
                type: 'sam_hoi',
                category: 'lunar',
                title: `Khóa Lễ Sám Hối (14/${lMonth}${leapStr} ÂL)`,
                date: dateStr,
                startTime: '16:00',
                endTime: '20:00',
                isSamHoi: true,
                description: 'Khóa Lễ Sám hối định kỳ 14 Âm lịch (16:00 - 20:00)'
            });
        }

        // Cuối tháng: 29 hoặc 30 ÂL: SÁM HỐI (16:00 - 20:00)
        if (lDay === totalLunarDays) {
            const mType = totalLunarDays === 30 ? 'Tháng đủ 30' : 'Tháng thiếu 29';
            rawEvents.push({
                id: `lunar-sh-end-${dateStr}`,
                type: 'sam_hoi',
                category: 'lunar',
                title: `Khóa Lễ Sám Hối (Ngày ${totalLunarDays}/${lMonth}${leapStr} ÂL - ${mType})`,
                date: dateStr,
                startTime: '16:00',
                endTime: '20:00',
                isSamHoi: true,
                description: `Khóa Lễ Sám hối cuối tháng (${mType})`
            });
        }

        // PHÓNG SANH: CHỈ DIỄN RA VÀO NGÀY CHỦ NHẬT ĐẦU TIÊN SAU NGÀY 15 ÂM LỊCH (05:00 - 08:00)
        // Tuyệt đối không phát sinh vào bất kỳ ngày nào khác
        const isPS = window.AmLich && window.AmLich.isOfficialPhongSanh
            ? window.AmLich.isOfficialPhongSanh(d, m, y)
            : false;

        if (isPS) {
            rawEvents.push({
                id: `lunar-ps-sun-ram-${dateStr}`,
                type: 'phong_sanh',
                category: 'lunar',
                title: `Phóng Sanh (Chủ Nhật đầu tiên sau Rằm 15/${lMonth}${leapStr} ÂL)`,
                date: dateStr,
                startTime: '05:00',
                endTime: '08:00',
                isSundayAfterRam: true,
                description: 'Lễ Phóng sanh duy nhất trong tháng: diễn ra vào sáng Chủ Nhật đầu tiên sau ngày 15 Âm lịch (05:00 - 08:00)'
            });
        }
    }

    // Lịch dạy học trong ngày
    state.sessions.forEach(sess => {
        if (sess.date === dateStr) {
            const cal = calculateSessionSalary(sess, state.salarySettings.hourlyRate);
            rawEvents.push({ ...sess, category: 'teaching', salaryInfo: cal });
        }
    });

    // Sự kiện cá nhân trong ngày
    state.personalEvents.forEach(p => {
        if (p.date === dateStr) {
            rawEvents.push({ ...p, category: 'personal' });
        }
    });

    rawEvents.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
    return rawEvents;
}

// =========================================================================
// 6. QUẢN LÝ LỊCH DẠY HỌC (TỰ ĐỘNG TẠO 14 TUẦN & TÍNH LƯƠNG)
// =========================================================================

function previewTeachingSchedule(courseData) {
    const { 
        title, 
        branch, 
        studentCount, 
        startDate, 
        dayOfWeek, 
        startTime, 
        endTime, 
        location, 
        note, 
        role, 
        jobType, 
        classModel, 
        trialType, 
        trialStudents,
        startWeek
    } = courseData;

    const isSingleOnly = (jobType === 'single');
    const startObj = parseDateISO(startDate);
    const targetDay = isSingleOnly ? startObj.getDay() : Number(dayOfWeek);
    const totalWeeks = isSingleOnly ? 1 : (courseData.weeksCount ? Number(courseData.weeksCount) : (role === 'TA' ? 13 : 15));
    const firstWeekNum = isSingleOnly ? 1 : Math.min(totalWeeks, Math.max(1, Number(startWeek) || 1));

    let currentDayOfWeek = startObj.getDay();
    let diffDays = targetDay - currentDayOfWeek;
    if (diffDays < 0) {
        diffDays += 7;
    }
    const firstSessionDate = isSingleOnly
        ? new Date(startObj.getFullYear(), startObj.getMonth(), startObj.getDate())
        : new Date(startObj.getFullYear(), startObj.getMonth(), startObj.getDate() + diffDays);

    const generatedSessions = [];
    const courseId = isSingleOnly ? null : ('course-' + Date.now());

    for (let week = firstWeekNum; week <= totalWeeks; week++) {
        const offsetWeeks = week - firstWeekNum;
        const sessionDate = new Date(firstSessionDate.getFullYear(), firstSessionDate.getMonth(), firstSessionDate.getDate() + offsetWeeks * 7);
        const dateStr = formatDateISO(sessionDate);
        const d = sessionDate.getDate();
        const m = sessionDate.getMonth() + 1;
        const y = sessionDate.getFullYear();

        let lunar = [0, 0, 0, 0];
        let totalLunarDays = 30;
        let isDay14OrEnd = false;
        let lunarDesc = '';

        if (window.AmLich && window.AmLich.convertSolar2Lunar) {
            lunar = window.AmLich.convertSolar2Lunar(d, m, y, 7.0);
            const lDay = lunar[0], lMonth = lunar[1], lYear = lunar[2], lLeap = lunar[3];
            totalLunarDays = window.AmLich.getDaysInLunarMonth(lMonth, lYear, lLeap);
            const leapStr = lLeap === 1 ? ' (N)' : '';
            lunarDesc = `${lDay}/${lMonth}${leapStr} ÂL`;

            if (lDay === 14 || lDay === totalLunarDays) {
                isDay14OrEnd = true;
            }
        }

        const sessionCandidate = {
            id: isSingleOnly ? `single-${Date.now()}` : `${courseId}-w${week}`,
            courseId,
            isSingleSession: isSingleOnly,
            courseTitle: title,
            branch: branch || 'MindX',
            studentCount: Number(studentCount) || 1,
            weekNumber: isSingleOnly ? null : week,
            totalWeeks: isSingleOnly ? null : totalWeeks,
            title: isSingleOnly ? `${title} (Dạy thay - 1 buổi)` : `${title} (Tuần ${week}/${totalWeeks})`,
            date: dateStr,
            startTime,
            endTime,
            location: location || branch || 'Tại lớp học',
            note: note || '',
            role: role || 'LEC',
            jobType: jobType || 'regular',
            classModel: classModel || 'standard_gt3',
            trialType: trialType || 'offline_normal',
            trialStudents: Number(trialStudents) || Number(studentCount) || 1,
            lunarDay: lunar[0],
            lunarMonth: lunar[1],
            lunarYear: lunar[2],
            isLeap: lunar[3],
            isDay14OrEnd,
            lunarDesc
        };

        const salCal = calculateSessionSalary(sessionCandidate, state.salarySettings.hourlyRate);
        sessionCandidate.salaryInfo = salCal;

        const existingEventsInDay = getAllRawEventsForDate(dateStr);
        const conflicts = validateEventConflicts(sessionCandidate, existingEventsInDay);

        let samHoiConflict = null;
        if (isDay14OrEnd) {
            const samHoiDummy = {
                title: `Khóa Lễ Sám Hối (${lunar[0]} ÂL)`,
                startTime: '16:00',
                endTime: '20:00'
            };
            const shCheck = checkPairConflict(sessionCandidate, samHoiDummy);
            if (shCheck) {
                samHoiConflict = shCheck;
            }
        }

        let status = 'safe';
        let statusMessage = 'Lịch học an toàn';

        if (conflicts.length > 0 || samHoiConflict) {
            status = 'danger';
            const reasons = [];
            if (samHoiConflict) {
                reasons.push(`Xung đột lịch SÁM HỐI (16:00 - 20:00): ${samHoiConflict.description}`);
            }
            conflicts.forEach(c => {
                if (!c.conflictingWith.isSamHoi) {
                    reasons.push(`Xung đột với [${c.conflictingWith.title}]: ${c.description}`);
                }
            });
            statusMessage = reasons.join('; ');
        } else if (isDay14OrEnd) {
            status = 'warning';
            statusMessage = `Rơi vào ngày ${lunar[0]} ÂL (ngày Sám hối) nhưng khung giờ dạy an toàn (cách tối thiểu 30 phút)`;
        }

        sessionCandidate.status = status;
        sessionCandidate.statusMessage = statusMessage;
        sessionCandidate.conflicts = conflicts;
        sessionCandidate.samHoiConflict = samHoiConflict;

        generatedSessions.push(sessionCandidate);
    }

    return {
        isSingleOnly,
        course: isSingleOnly ? null : {
            id: courseId,
            title,
            branch: branch || 'MindX',
            studentCount: Number(studentCount) || 1,
            startDate,
            dayOfWeek: targetDay,
            startTime,
            endTime,
            location: location || branch,
            note,
            role: role || 'LEC',
            jobType: jobType || 'regular',
            classModel: classModel || 'standard_gt3',
            trialType: trialType || 'offline_normal',
            trialStudents: Number(trialStudents) || Number(studentCount) || 1,
            startWeek: firstWeekNum,
            weeksCount: totalWeeks,
            createdAt: new Date().toISOString()
        },
        sessions: generatedSessions
    };
}

// =========================================================================
// 7. TIME PRESETS & DURATION PILLS LOGIC (DESIGN TASTE FRONTEND)
// =========================================================================

const WHEEL_ITEM_HEIGHT = 36;
const WHEEL_MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
let isProgrammaticWheelScroll = false;

function buildWheelColumn(colEl, values, onChangeIdx) {
    if (!colEl) return;
    colEl.innerHTML = '';

    const topSpacer = document.createElement('div');
    topSpacer.className = 'ios-wheel-spacer';
    colEl.appendChild(topSpacer);

    values.forEach((val, idx) => {
        const item = document.createElement('div');
        item.className = 'ios-wheel-item text-sm text-slate-400 font-medium';
        item.dataset.index = idx;
        item.dataset.val = val;
        item.textContent = String(val).padStart(2, '0');
        item.addEventListener('click', () => {
            colEl.scrollTo({ top: idx * WHEEL_ITEM_HEIGHT, behavior: 'smooth' });
        });
        colEl.appendChild(item);
    });

    const botSpacer = document.createElement('div');
    botSpacer.className = 'ios-wheel-spacer';
    colEl.appendChild(botSpacer);

    const updateActiveStyle = () => {
        const centerIdx = Math.max(0, Math.min(values.length - 1, Math.round(colEl.scrollTop / WHEEL_ITEM_HEIGHT)));
        colEl.querySelectorAll('.ios-wheel-item').forEach(el => {
            const idx = Number(el.dataset.index);
            if (idx === centerIdx) {
                el.className = 'ios-wheel-item text-xl font-extrabold text-emerald-800 scale-105';
            } else if (Math.abs(idx - centerIdx) === 1) {
                el.className = 'ios-wheel-item text-sm font-semibold text-slate-500';
            } else {
                el.className = 'ios-wheel-item text-xs font-medium text-slate-300';
            }
        });
        return centerIdx;
    };

    let scrollTimer = null;
    colEl.addEventListener('scroll', () => {
        const idx = updateActiveStyle();
        if (isProgrammaticWheelScroll) return;
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
            onChangeIdx(idx);
        }, 70);
    }, { passive: true });

    // Hỗ trợ kéo chuột dọc như trên màn hình cảm ứng iPhone
    let isDragging = false;
    let startY = 0;
    let startTop = 0;
    colEl.addEventListener('mousedown', (e) => {
        isDragging = true;
        startY = e.clientY;
        startTop = colEl.scrollTop;
        colEl.style.scrollSnapType = 'none';
    });
    window.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        const dy = e.clientY - startY;
        colEl.scrollTop = startTop - dy;
    });
    window.addEventListener('mouseup', () => {
        if (!isDragging) return;
        isDragging = false;
        colEl.style.scrollSnapType = 'y mandatory';
        const idx = Math.max(0, Math.min(values.length - 1, Math.round(colEl.scrollTop / WHEEL_ITEM_HEIGHT)));
        colEl.scrollTo({ top: idx * WHEEL_ITEM_HEIGHT, behavior: 'smooth' });
    });
}

function initAppleTimeWheels() {
    const hours = Array.from({ length: 24 }, (_, i) => i);
    const readFromWheels = () => {
        const shEl = document.getElementById('wheel-start-hour');
        const smEl = document.getElementById('wheel-start-min');
        const ehEl = document.getElementById('wheel-end-hour');
        const emEl = document.getElementById('wheel-end-min');
        if (!shEl || !smEl || !ehEl || !emEl) return;

        const sh = Math.max(0, Math.min(23, Math.round(shEl.scrollTop / WHEEL_ITEM_HEIGHT)));
        const smIdx = Math.max(0, Math.min(WHEEL_MINUTES.length - 1, Math.round(smEl.scrollTop / WHEEL_ITEM_HEIGHT)));
        const eh = Math.max(0, Math.min(23, Math.round(ehEl.scrollTop / WHEEL_ITEM_HEIGHT)));
        const emIdx = Math.max(0, Math.min(WHEEL_MINUTES.length - 1, Math.round(emEl.scrollTop / WHEEL_ITEM_HEIGHT)));

        let sMin = sh * 60 + WHEEL_MINUTES[smIdx];
        let eMin = eh * 60 + WHEEL_MINUTES[emIdx];
        if (eMin <= sMin) {
            eMin = Math.min(23 * 60 + 55, sMin + 30);
            if (eMin <= sMin) sMin = Math.max(0, eMin - 30);
        }
        syncTeachTimeSliderUI(minutesToTime(sMin), minutesToTime(eMin), false);
    };

    buildWheelColumn(document.getElementById('wheel-start-hour'), hours, readFromWheels);
    buildWheelColumn(document.getElementById('wheel-start-min'), WHEEL_MINUTES, readFromWheels);
    buildWheelColumn(document.getElementById('wheel-end-hour'), hours, readFromWheels);
    buildWheelColumn(document.getElementById('wheel-end-min'), WHEEL_MINUTES, readFromWheels);
}

function setWheelPosition(colEl, index, smooth = true) {
    if (!colEl) return;
    const top = Math.max(0, index) * WHEEL_ITEM_HEIGHT;
    if (smooth) {
        colEl.scrollTo({ top, behavior: 'smooth' });
    } else {
        colEl.scrollTop = top;
    }
    colEl.querySelectorAll('.ios-wheel-item').forEach(el => {
        const idx = Number(el.dataset.index);
        if (idx === index) {
            el.className = 'ios-wheel-item text-xl font-extrabold text-emerald-800 scale-105';
        } else if (Math.abs(idx - index) === 1) {
            el.className = 'ios-wheel-item text-sm font-semibold text-slate-500';
        } else {
            el.className = 'ios-wheel-item text-xs font-medium text-slate-300';
        }
    });
}

function syncTeachTimeSliderUI(startStr, endStr, scrollWheels = true) {
    const sMin = timeToMinutes(startStr);
    const eMin = timeToMinutes(endStr);

    const sInput = document.getElementById('teach-start-time');
    const eInput = document.getElementById('teach-end-time');
    const sDisp = document.getElementById('display-teach-start');
    const eDisp = document.getElementById('display-teach-end');
    const fill = document.getElementById('teach-time-range-fill');
    const durBadge = document.getElementById('teach-time-duration-badge');

    if (sInput) sInput.value = startStr;
    if (eInput) eInput.value = endStr;
    if (sDisp) sDisp.textContent = startStr;
    if (eDisp) eDisp.textContent = endStr;

    if (scrollWheels) {
        isProgrammaticWheelScroll = true;
        const [sh, sm] = startStr.split(':').map(Number);
        const [eh, em] = endStr.split(':').map(Number);
        const smIdx = Math.round(sm / 5) % 12;
        const emIdx = Math.round(em / 5) % 12;
        setWheelPosition(document.getElementById('wheel-start-hour'), sh, true);
        setWheelPosition(document.getElementById('wheel-start-min'), smIdx, true);
        setWheelPosition(document.getElementById('wheel-end-hour'), eh, true);
        setWheelPosition(document.getElementById('wheel-end-min'), emIdx, true);
        setTimeout(() => { isProgrammaticWheelScroll = false; }, 350);
    }

    if (fill) {
        const leftPct = (sMin / 1440) * 100;
        const widthPct = Math.max(1, ((eMin - sMin) / 1440) * 100);
        fill.style.left = `${leftPct}%`;
        fill.style.width = `${widthPct}%`;
    }
    if (durBadge) {
        const hrs = (eMin - sMin) / 60;
        durBadge.textContent = `${hrs % 1 === 0 ? hrs.toFixed(0) : hrs.toFixed(2).replace(/0$/, '')} giờ`;
    }
    highlightActiveTimePreset(startStr, endStr);
    updateLiveSalaryEstimate();
}

const DEFAULT_TIME_PRESETS = [
    { start: '08:00', end: '10:00', label: 'Sáng 1 (2h)' },
    { start: '09:30', end: '11:30', label: 'Sáng 2 (2h)' },
    { start: '14:00', end: '16:00', label: 'Chiều 1 (2h)' },
    { start: '15:30', end: '17:30', label: 'Chiều 2 (2h)' },
    { start: '17:30', end: '19:30', label: 'Tối 1 (2h)' },
    { start: '18:00', end: '20:00', label: 'Tối 2 (2h)' },
    { start: '18:00', end: '20:30', label: 'Tối 3 (2.5h)' },
    { start: '19:30', end: '21:30', label: 'Tối 4 (2h)' }
];

function renderTimePresetsGrid() {
    const grid = document.getElementById('time-presets-grid');
    if (!grid) return;

    const curStart = document.getElementById('teach-start-time')?.value || '18:00';
    const curEnd = document.getElementById('teach-end-time')?.value || '20:30';
    const allPresets = [
        ...DEFAULT_TIME_PRESETS.map(p => ({ ...p, isCustom: false })),
        ...(state.customTimePresets || []).map(p => ({ ...p, isCustom: true }))
    ];

    grid.innerHTML = allPresets.map(p => {
        const isActive = (p.start === curStart && p.end === curEnd);
        const cls = isActive
            ? 'time-preset-btn relative px-2.5 py-2 rounded-xl text-xs font-bold transition-all duration-150 bg-emerald-800 text-white shadow-sm ring-2 ring-emerald-500 scale-[0.98] text-center flex flex-col items-center'
            : 'time-preset-btn relative px-2.5 py-2 rounded-xl text-xs font-medium transition-all duration-150 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 border border-slate-200 shadow-xs active:scale-95 text-center flex flex-col items-center';
        const subCls = isActive ? 'text-[10px] text-emerald-200 font-normal' : 'text-[10px] text-slate-400 font-normal';
        const delBtn = p.isCustom
            ? `<span onclick="event.stopPropagation(); deleteCustomTimePreset('${p.start}', '${p.end}');" title="Xóa khung giờ này" class="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow hover:bg-red-600">×</span>`
            : '';
        return `
            <button type="button" onclick="applyTimePreset('${p.start}', '${p.end}')" data-start="${p.start}" data-end="${p.end}" class="${cls}">
                ${delBtn}
                <span class="font-bold font-mono">${p.start} - ${p.end}</span>
                <span class="${subCls}">${p.label}</span>
            </button>
        `;
    }).join('');
}

function saveCustomTimePresetIfNew(start, end) {
    if (!start || !end) return;
    const durMin = timeToMinutes(end) - timeToMinutes(start);
    if (durMin <= 0) return;

    const existsInDefault = DEFAULT_TIME_PRESETS.some(p => p.start === start && p.end === end);
    const existsInCustom = (state.customTimePresets || []).some(p => p.start === start && p.end === end);
    if (existsInDefault || existsInCustom) return;

    const hrs = durMin / 60;
    const hrsStr = hrs % 1 === 0 ? `${hrs.toFixed(0)}h` : `${hrs.toFixed(1)}h`;
    state.customTimePresets.push({
        start,
        end,
        label: `Đã lưu (${hrsStr})`
    });
    saveStorage();
    renderTimePresetsGrid();
}

function deleteCustomTimePreset(start, end) {
    state.customTimePresets = (state.customTimePresets || []).filter(p => !(p.start === start && p.end === end));
    saveStorage();
    renderTimePresetsGrid();
    showToast(`Đã xóa khung giờ ${start} - ${end}`, 'info');
}

window.deleteCustomTimePreset = deleteCustomTimePreset;

/**
 * Đặt nhanh khung giờ ca học chuẩn
 */
function applyTimePreset(start, end) {
    syncTeachTimeSliderUI(start, end);
}

function highlightActiveTimePreset(start, end) {
    const buttons = document.querySelectorAll('.time-preset-btn');
    buttons.forEach(btn => {
        const isActive = (btn.dataset.start === start && btn.dataset.end === end);
        btn.className = isActive
            ? 'time-preset-btn relative px-2.5 py-2 rounded-xl text-xs font-bold transition-all duration-150 bg-emerald-800 text-white shadow-sm ring-2 ring-emerald-500 scale-[0.98] text-center flex flex-col items-center'
            : 'time-preset-btn relative px-2.5 py-2 rounded-xl text-xs font-medium transition-all duration-150 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 border border-slate-200 shadow-xs active:scale-95 text-center flex flex-col items-center';
        const sub = btn.querySelector('span:last-child');
        if (sub) {
            sub.className = isActive ? 'text-[10px] text-emerald-200 font-normal' : 'text-[10px] text-slate-400 font-normal';
        }
    });
}

/**
 * Đặt thời lượng nhanh (cộng dồn từ giờ bắt đầu)
 */
function applyDurationHours(hours) {
    const sInput = document.getElementById('teach-start-time');
    if (!sInput || !sInput.value) return;

    const sMin = timeToMinutes(sInput.value);
    const eMin = sMin + hours * 60;
    if (eMin <= 24 * 60) {
        syncTeachTimeSliderUI(sInput.value, minutesToTime(eMin));
    }
}

/**
 * Điều chỉnh số lượng học viên (+ / -)
 */
function changeStudentCount(delta) {
    const input = document.getElementById('teach-student-count');
    if (!input) return;
    let val = Number(input.value) || 1;
    val = Math.max(1, Math.min(50, val + delta));
    input.value = val;
    updateStudentCountBadge(val);
    updateLiveSalaryEstimate();
}

function updateStudentCountBadge(count) {
    const badge = document.getElementById('badge-student-feedback');
    if (!badge) return;

    const jobType = document.getElementById('teach-job-type')?.value || 'regular';
    if (jobType === 'trial') {
        badge.innerHTML = `🎯 Ca Trial: <b>${count} học viên</b> (Offline: 80k + ${formatCurrency(count * 30000)})`;
        badge.className = 'text-[11px] font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200 block mt-1';
        return;
    }

    if (count === 1) {
        badge.innerHTML = `👤 Lớp 1-1: <b>Tính 100% lương theo giờ</b>`;
        badge.className = 'text-[11px] font-medium text-blue-800 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200 block mt-1';
    } else if (count <= 3) {
        badge.innerHTML = `⚠️ Sĩ số ${count} HS (≤ 3): <b>Tính 75% lương theo giờ</b> (Thiếu sĩ số)`;
        badge.className = 'text-[11px] font-medium text-purple-800 bg-purple-50 px-2 py-0.5 rounded-lg border border-purple-200 block mt-1';
    } else {
        badge.innerHTML = `✅ Sĩ số ${count} HS (> 3): <b>Tính 100% lương theo giờ</b> (Đủ sĩ số)`;
        badge.className = 'text-[11px] font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200 block mt-1';
    }
}

/**
 * Live Estimate thu nhập ngay trong form tạo lớp
 */
function updateLiveSalaryEstimate() {
    const sInput = document.getElementById('teach-start-time');
    const eInput = document.getElementById('teach-end-time');
    const roleInput = document.getElementById('teach-role');
    const jobTypeInput = document.getElementById('teach-job-type');
    const studentInput = document.getElementById('teach-student-count');
    const trialTypeInput = document.getElementById('teach-trial-type');
    const estimateEl = document.getElementById('live-salary-estimate-box');

    if (!sInput || !eInput || !estimateEl) return;

    const dummySession = {
        startTime: sInput.value,
        endTime: eInput.value,
        role: roleInput ? roleInput.value : 'LEC',
        jobType: jobTypeInput ? jobTypeInput.value : 'regular',
        studentCount: studentInput ? Number(studentInput.value) : 1,
        trialType: trialTypeInput ? trialTypeInput.value : 'offline_normal',
        trialStudents: studentInput ? Number(studentInput.value) : 1
    };

    const roleVal = roleInput ? roleInput.value : 'LEC';
    const jobVal = jobTypeInput ? jobTypeInput.value : 'regular';
    const isSingleOnly = (jobVal === 'single');
    const totalWeeks = isSingleOnly ? 1 : (roleVal === 'TA' ? 13 : 15);
    const startWeekInput = document.getElementById('teach-start-week');
    const startWeek = isSingleOnly ? 1 : (startWeekInput ? Math.min(totalWeeks, Math.max(1, Number(startWeekInput.value) || 1)) : 1);
    const sessionsCount = isSingleOnly ? 1 : (totalWeeks - startWeek + 1);

    const badgeWeeksRule = document.getElementById('badge-weeks-rule');
    if (badgeWeeksRule) {
        if (isSingleOnly) {
            badgeWeeksRule.innerHTML = `⚡ <b>1 buổi đơn (Dạy thay)</b> • Không lặp lại`;
            badgeWeeksRule.className = 'text-[11px] font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200 mt-1';
        } else if (roleVal === 'TA') {
            badgeWeeksRule.innerHTML = `🧑‍🏫 TA: Tự động đến <b>Tuần 13</b> (bỏ Tuần 14–15) • Còn <b>${sessionsCount} buổi</b>`;
            badgeWeeksRule.className = 'text-[11px] font-medium text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-200 mt-1';
        } else {
            badgeWeeksRule.innerHTML = `👨‍🏫 LEC: Đầy đủ đến <b>Tuần 15</b> • Tổng <b>${sessionsCount} buổi</b>`;
            badgeWeeksRule.className = 'text-[11px] font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200 mt-1';
        }
    }

    const cal = calculateSessionSalary(dummySession, state.salarySettings.hourlyRate);
    const totalCourseSalary = cal.salary * sessionsCount;
    const summaryLabel = isSingleOnly
        ? `Tổng 1 buổi đơn (Dạy thay)`
        : `Dự toán ${sessionsCount} buổi (Tuần ${startWeek}→${totalWeeks})`;

    estimateEl.innerHTML = `
        <div class="flex items-center justify-between text-xs flex-wrap gap-1">
            <span class="text-slate-600">Thời lượng ca học: <b>${cal.durationHours.toFixed(1)} giờ</b></span>
            <span class="text-slate-600">Quy tắc: <b>${cal.noteDesc}</b></span>
        </div>
        <div class="flex items-baseline justify-between mt-1 pt-1 border-t border-emerald-200/60 flex-wrap gap-2">
            <span class="font-bold text-slate-700 text-xs">Thu nhập 1 buổi: <b class="text-emerald-800 font-mono text-sm">${formatCurrency(cal.salary)}</b></span>
            <span class="font-extrabold text-emerald-900 text-xs">${summaryLabel}: <b class="font-mono text-base text-emerald-800">${formatCurrency(totalCourseSalary)}</b></span>
        </div>
    `;
}

// =========================================================================
// 8. UI RENDERERS & EVENT HANDLERS
// =========================================================================

function setViewMode(mode) {
    state.viewMode = mode;
    ['month', 'week', 'teach', 'materials', 'salary', 'agenda'].forEach(m => {
        const btn = document.getElementById(`tab-btn-${m}`);
        const view = document.getElementById(`view-${m}`);
        if (btn && view) {
            if (m === mode) {
                btn.className = m === 'salary'
                    ? 'px-3.5 py-2 rounded-xl text-sm font-bold transition-all bg-[#4A7A99] text-white shadow-sm shadow-[#4A7A99]/30 flex items-center gap-1.5 flex-shrink-0'
                    : 'px-3.5 py-2 rounded-xl text-sm font-semibold transition-all bg-[#4A7A99] text-white shadow-sm shadow-[#4A7A99]/30 flex items-center gap-1.5 flex-shrink-0';
                view.classList.remove('hidden');
            } else {
                btn.className = 'px-3.5 py-2 rounded-xl text-sm font-medium transition-all text-slate-600 hover:text-[#3B6987] hover:bg-[#4A7A99]/10 flex items-center gap-1.5 flex-shrink-0';
                view.classList.add('hidden');
            }
        }
    });

    renderCurrentView();
    if (mode === 'teach') {
        const sVal = document.getElementById('teach-start-time')?.value || '18:00';
        const eVal = document.getElementById('teach-end-time')?.value || '20:30';
        setTimeout(() => syncTeachTimeSliderUI(sVal, eVal, true), 20);
    }
}

function renderCurrentView() {
    switch (state.viewMode) {
        case 'month':
            renderMonthCalendar();
            break;
        case 'week':
            renderWeekCalendar();
            break;
        case 'teach':
            renderTeachingCoursesList();
            break;
        case 'materials':
            renderMaterialsLibrary();
            break;
        case 'salary':
            renderMonthlySalaryView();
            break;
        case 'agenda':
            renderAgendaView();
            break;
    }
    updateSummaryStats();
}

function getPayoutDateInfo(year, month) {
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    return {
        nextMonth,
        nextYear,
        text: `20/${String(nextMonth).padStart(2, '0')}/${nextYear}`
    };
}

function updateSummaryStats() {
    const curYear = state.currentDate.getFullYear();
    const curMonth = state.currentDate.getMonth() + 1;
    const events = getEventsForMonth(curYear, curMonth);

    const psCount = events.filter(e => e.type === 'phong_sanh').length;
    const shCount = events.filter(e => e.type === 'sam_hoi').length;
    const teachCount = events.filter(e => e.category === 'teaching').length;
    const personalCount = events.filter(e => e.category === 'personal').length;

    const elPs = document.getElementById('stat-ps-count');
    const elSh = document.getElementById('stat-sh-count');
    const elTeach = document.getElementById('stat-teach-count');
    const elPersonal = document.getElementById('stat-personal-count');

    if (elPs) elPs.textContent = psCount;
    if (elSh) elSh.textContent = shCount;
    if (elTeach) elTeach.textContent = teachCount;
    if (elPersonal) elPersonal.textContent = personalCount;

    const monthSal = getMonthlySalarySummary(curYear, curMonth);
    const elMonthSalary = document.getElementById('stat-month-salary');
    if (elMonthSalary) {
        elMonthSalary.textContent = formatCurrency(monthSal.totalSalary);
    }
    const elPayday = document.getElementById('stat-payday-badge');
    if (elPayday) {
        const payout = getPayoutDateInfo(curYear, curMonth);
        elPayday.textContent = `T${curMonth} → Nhận ${payout.text}`;
    }
}

// Render Calendar Tháng
function renderMonthCalendar() {
    const container = document.getElementById('calendar-grid');
    if (!container) return;
    container.innerHTML = '';

    const year = state.currentDate.getFullYear();
    const month = state.currentDate.getMonth() + 1;

    const monthTitleEl = document.getElementById('current-month-title');
    const lunarYearCanChi = window.AmLich ? window.AmLich.getYearCanChi(year) : '';
    if (monthTitleEl) {
        monthTitleEl.innerHTML = `Tháng ${month} / ${year} <span class="text-sm font-normal text-emerald-700 ml-2">(Năm ${lunarYearCanChi})</span>`;
    }

    const firstDayObj = new Date(year, month - 1, 1);
    const daysInMonth = new Date(year, month, 0).getDate();
    const prevDaysInMonth = new Date(year, month - 1, 0).getDate();

    let startDayOfWeek = firstDayObj.getDay();
    startDayOfWeek = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1;

    const todayStr = formatDateISO(new Date());

    for (let i = startDayOfWeek - 1; i >= 0; i--) {
        const prevDay = prevDaysInMonth - i;
        const cell = document.createElement('div');
        cell.className = 'min-h-[75px] sm:min-h-[105px] md:min-h-[120px] p-1.5 sm:p-2 bg-slate-50/60 rounded-xl border border-slate-100 opacity-40 text-slate-400 flex flex-col justify-between';
        cell.innerHTML = `
            <div class="flex justify-between items-center text-xs">
                <span class="font-semibold">${prevDay}</span>
            </div>
        `;
        container.appendChild(cell);
    }

    for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const isToday = dateStr === todayStr;

        let lunarText = '';
        let isSpecialLunar = false;
        let specialIcon = '';
        if (window.AmLich) {
            const lunar = window.AmLich.convertSolar2Lunar(d, month, year, 7.0);
            const lDay = lunar[0], lMonth = lunar[1], lLeap = lunar[3];
            const totalDays = window.AmLich.getDaysInLunarMonth(lMonth, lunar[2], lLeap);

            if (lDay === 1) {
                lunarText = `<span class="font-bold text-slate-700">1/${lMonth}${lLeap ? 'N' : ''} ÂL</span>`;
                isSpecialLunar = true;
                specialIcon = '🗓️';
            } else if (lDay === 15) {
                lunarText = `<span class="font-bold text-amber-600">15 (Rằm)</span>`;
                isSpecialLunar = true;
                specialIcon = '🌕';
            } else if (lDay === 14) {
                lunarText = `<span class="font-semibold text-purple-700">14 ÂL</span>`;
                isSpecialLunar = true;
                specialIcon = '📿';
            } else if (lDay === totalDays) {
                lunarText = `<span class="font-bold text-purple-800">${totalDays} ÂL</span>`;
                isSpecialLunar = true;
                specialIcon = '🌙';
            } else {
                lunarText = `<span class="text-slate-400">${lDay}</span>`;
            }
        }

        const dayEvents = getAllRawEventsForDate(dateStr).filter(ev => {
            if (ev.type === 'phong_sanh' && !state.filters.phongSanh) return false;
            if (ev.type === 'sam_hoi' && !state.filters.samHoi) return false;
            if (ev.category === 'teaching' && !state.filters.teaching) return false;
            if (ev.category === 'personal' && !state.filters.personal) return false;
            return true;
        });

        let hasDayConflict = false;
        for (let i = 0; i < dayEvents.length; i++) {
            for (let j = i + 1; j < dayEvents.length; j++) {
                if (checkPairConflict(dayEvents[i], dayEvents[j])) {
                    hasDayConflict = true;
                    break;
                }
            }
            if (hasDayConflict) break;
        }

        const cell = document.createElement('div');
        cell.className = `min-h-[75px] sm:min-h-[105px] md:min-h-[125px] p-1.5 sm:p-2 bg-white rounded-xl sm:rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between hover:shadow-md hover:border-emerald-300 relative group ${
            isToday ? 'border-2 border-emerald-600 bg-emerald-50/20 shadow-sm' : hasDayConflict ? 'border-red-300 bg-red-50/20' : 'border-slate-200/80'
        }`;

        let eventsHtml = '';
        const maxSlice = window.innerWidth < 640 ? 2 : 3;
        dayEvents.slice(0, maxSlice).forEach(ev => {
            let badgeBg = 'bg-slate-100 text-slate-700 border-slate-200';
            let icon = '•';
            let extraMoney = '';

            if (ev.type === 'phong_sanh') {
                badgeBg = 'bg-emerald-50 text-emerald-900 border-emerald-200 font-bold';
                icon = '🕊️';
            } else if (ev.type === 'sam_hoi') {
                badgeBg = 'bg-purple-50 text-purple-800 border-purple-200 font-medium';
                icon = '📿';
            } else if (ev.category === 'teaching') {
                const isConflict = ev.status === 'danger' || hasDayConflict;
                badgeBg = isConflict
                    ? 'bg-red-50 text-red-700 border-red-200 font-medium animate-pulse'
                    : 'bg-blue-50 text-blue-800 border-blue-200';
                icon = isConflict ? '⚠️' : (ev.jobType === 'trial' ? '🎯' : '📚');
                if (ev.salaryInfo) {
                    extraMoney = `<span class="hidden sm:inline font-bold text-emerald-800 ml-auto font-mono text-[10px]">${formatCurrencyShort(ev.salaryInfo.salary)}</span>`;
                }
            } else if (ev.category === 'personal') {
                badgeBg = 'bg-amber-50 text-amber-800 border-amber-200';
                icon = '📌';
            }

            eventsHtml += `
                <div class="px-1 sm:px-1.5 py-0.5 rounded-md sm:rounded-lg border text-[9px] sm:text-[11px] flex items-center gap-1 ${badgeBg}" title="${ev.title} (${ev.startTime}-${ev.endTime}) - ${ev.branch || ''}">
                    <span>${icon}</span>
                    <span class="truncate">${ev.startTime} ${ev.title}</span>
                    ${extraMoney}
                </div>
            `;
        });

        if (dayEvents.length > maxSlice) {
            eventsHtml += `
                <div class="text-[9px] sm:text-[10px] text-slate-500 font-medium pl-0.5 sm:pl-1">
                    +${dayEvents.length - maxSlice} sự kiện nữa...
                </div>
            `;
        }

        cell.innerHTML = `
            <div>
                <div class="flex justify-between items-center mb-1 sm:mb-1.5">
                    <div class="flex items-center gap-1 sm:gap-1.5">
                        <span class="text-xs sm:text-sm md:text-base font-bold ${isToday ? 'text-emerald-800' : 'text-slate-800'}">${d}</span>
                        ${isToday ? '<span class="hidden sm:inline px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-emerald-700 text-white uppercase tracking-wider">Hôm nay</span>' : ''}
                    </div>
                    <div class="text-[10px] sm:text-xs flex items-center gap-0.5">
                        ${specialIcon ? `<span class="text-[10px] sm:text-[11px]">${specialIcon}</span>` : ''}
                        ${lunarText}
                    </div>
                </div>
                <div class="space-y-0.5 sm:space-y-1">
                    ${eventsHtml}
                </div>
            </div>
            ${hasDayConflict ? `
                <div class="mt-1 flex items-center gap-1 text-[9px] sm:text-[10px] font-semibold text-red-600 bg-red-100/80 px-1 sm:px-1.5 py-0.5 rounded-md">
                    <span>⚠️</span>
                    <span class="hidden sm:inline">Xung đột 30p!</span>
                </div>
            ` : ''}
        `;

        cell.onclick = () => openDayDetailModal(dateStr);
        container.appendChild(cell);
    }

    const totalRendered = startDayOfWeek + daysInMonth;
    const remaining = (7 - (totalRendered % 7)) % 7;
    for (let nextDay = 1; nextDay <= remaining; nextDay++) {
        const cell = document.createElement('div');
        cell.className = 'min-h-[75px] sm:min-h-[105px] md:min-h-[120px] p-1.5 sm:p-2 bg-slate-50/60 rounded-xl border border-slate-100 opacity-40 text-slate-400 flex flex-col justify-between';
        cell.innerHTML = `
            <div class="flex justify-between items-center text-xs">
                <span class="font-semibold">${nextDay}</span>
            </div>
        `;
        container.appendChild(cell);
    }
}

// Render Calendar Tuần
function renderWeekCalendar() {
    const container = document.getElementById('week-timeline-container');
    if (!container) return;
    container.innerHTML = '';

    const curr = new Date(state.currentDate);
    const day = curr.getDay();
    const diff = curr.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(curr.setDate(diff));

    const weekDays = [];
    for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        weekDays.push(d);
    }

    const weekTitleEl = document.getElementById('current-week-title');
    if (weekTitleEl) {
        weekTitleEl.textContent = `Tuần từ ${formatDateVN(formatDateISO(weekDays[0]))} đến ${formatDateVN(formatDateISO(weekDays[6]))}`;
    }

    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-1 md:grid-cols-7 gap-3';

    weekDays.forEach(dObj => {
        const dateStr = formatDateISO(dObj);
        const isToday = dateStr === formatDateISO(new Date());
        const dayEvents = getAllRawEventsForDate(dateStr);

        let lunarInfo = '';
        if (window.AmLich) {
            const lunar = window.AmLich.convertSolar2Lunar(dObj.getDate(), dObj.getMonth() + 1, dObj.getFullYear(), 7.0);
            lunarInfo = `${lunar[0]}/${lunar[1]} ÂL`;
        }

        const col = document.createElement('div');
        col.className = `p-2.5 sm:p-3 rounded-xl sm:rounded-2xl border transition-all ${
            isToday ? 'border-emerald-600 bg-emerald-50/30 ring-1 ring-emerald-600' : 'border-slate-200 bg-white'
        } flex flex-col min-h-[140px] sm:min-h-[220px] md:min-h-[300px]`;

        let evListHtml = '';
        if (dayEvents.length === 0) {
            evListHtml = '<div class="text-xs text-slate-400 italic py-4 text-center">Không có lịch</div>';
        } else {
            dayEvents.forEach(ev => {
                let badgeColor = 'bg-slate-50 border-slate-200 text-slate-700';
                if (ev.type === 'phong_sanh') badgeColor = 'bg-emerald-50 border-emerald-200 text-emerald-900 font-bold';
                else if (ev.type === 'sam_hoi') badgeColor = 'bg-purple-50 border-purple-200 text-purple-800 font-medium';
                else if (ev.category === 'teaching') badgeColor = ev.status === 'danger' ? 'bg-red-50 border-red-300 text-red-700' : 'bg-blue-50 border-blue-200 text-blue-800';
                else if (ev.category === 'personal') badgeColor = 'bg-amber-50 border-amber-200 text-amber-800';

                let moneyTag = '';
                if (ev.salaryInfo) {
                    moneyTag = `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px] font-mono">${formatCurrency(ev.salaryInfo.salary)}</span>`;
                }

                evListHtml += `
                    <div class="p-2.5 rounded-xl border ${badgeColor} text-xs space-y-1.5">
                        <div class="font-bold flex justify-between items-center">
                            <span>${ev.startTime} - ${ev.endTime}</span>
                            ${ev.isSamHoi ? '<span class="text-[10px] bg-purple-200/60 px-1 rounded">Sám Hối</span>' : ''}
                            ${ev.type === 'phong_sanh' ? '<span class="text-[10px] bg-emerald-200/60 px-1 rounded">Phóng Sanh</span>' : ''}
                        </div>
                        <div class="font-medium">${ev.title}</div>
                        ${ev.branch ? `<div class="text-[10px] text-slate-500">🏢 ${ev.branch} • ${ev.studentCount || 1} HS</div>` : ''}
                        ${moneyTag ? `<div class="pt-1 flex items-center justify-between border-t border-slate-200/60">${moneyTag}</div>` : ''}
                    </div>
                `;
            });
        }

        col.innerHTML = `
            <div class="pb-2 mb-2 border-b border-slate-100 flex justify-between items-baseline">
                <div>
                    <span class="font-bold text-sm text-slate-800">${getDayOfWeekName(dObj)}</span>
                    <span class="text-xs text-slate-500 ml-1">${dObj.getDate()}/${dObj.getMonth() + 1}</span>
                </div>
                <span class="text-[11px] font-semibold text-emerald-700">${lunarInfo}</span>
            </div>
            <div class="space-y-2 flex-1">
                ${evListHtml}
            </div>
            <button onclick="openDayDetailModal('${dateStr}')" class="mt-3 w-full py-1.5 rounded-lg text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 transition-colors">
                + Thêm / Chi tiết
            </button>
        `;

        grid.appendChild(col);
    });

    container.appendChild(grid);
}

// Render View Bảng Tính Lương Tháng
function selectSalaryMonth(year, month) {
    state.currentDate = new Date(year, month - 1, 1);
    renderCurrentView();
    if (mode === 'teach') {
        const sVal = document.getElementById('teach-start-time')?.value || '18:00';
        const eVal = document.getElementById('teach-end-time')?.value || '20:30';
        setTimeout(() => syncTeachTimeSliderUI(sVal, eVal, true), 20);
    }
}
window.selectSalaryMonth = selectSalaryMonth;

function renderMonthlySalaryView() {
    const container = document.getElementById('salary-view-container');
    if (!container) return;
    container.innerHTML = '';

    const curYear = state.currentDate.getFullYear();
    const curMonth = state.currentDate.getMonth() + 1;
    const summary = getMonthlySalarySummary(curYear, curMonth);
    const payout = getPayoutDateInfo(curYear, curMonth);

    // Tạo bảng tổng hợp 4 kỳ lương gần nhất (ngày 20 hàng tháng)
    const cycleCardsHtml = [-1, 0, 1, 2].map(offset => {
        const d = new Date(curYear, curMonth - 1 + offset, 1);
        const y = d.getFullYear();
        const m = d.getMonth() + 1;
        const mSum = getMonthlySalarySummary(y, m);
        const pInfo = getPayoutDateInfo(y, m);
        const isSelected = (y === curYear && m === curMonth);
        return `
            <button type="button" onclick="selectSalaryMonth(${y}, ${m})" class="text-left p-4 rounded-2xl border transition-all ${
                isSelected
                    ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/30 shadow-sm'
                    : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-slate-50'
            }">
                <div class="flex items-center justify-between text-[11px] font-bold">
                    <span class="${isSelected ? 'text-emerald-800' : 'text-slate-600'}">Lương Tháng ${m}/${y}</span>
                    <span class="px-2 py-0.5 rounded-full ${isSelected ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600'}">Nhận ${pInfo.text}</span>
                </div>
                <div class="text-lg font-extrabold font-mono mt-1.5 ${mSum.totalSalary > 0 ? 'text-emerald-800' : 'text-slate-400'}">
                    ${formatCurrency(mSum.totalSalary)}
                </div>
                <div class="text-[11px] text-slate-500 mt-1">${mSum.totalSessions} buổi • ${mSum.totalHours.toFixed(1)} giờ</div>
            </button>
        `;
    }).join('');

    container.innerHTML = `
        <div class="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-sm space-y-3">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div class="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <span>🗓️</span>
                    <span>Kỳ Kết Lương MindX (Chuyển Khoản Ngày 20 Tháng Sau)</span>
                </div>
                <span class="text-[11px] text-slate-500">Ví dụ: Lương Tháng 10 nhận vào ngày 20/11 • Bấm chọn tháng để xem chi tiết</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                ${cycleCardsHtml}
            </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div class="p-6 bg-gradient-to-br from-[#5282A1] via-[#3D6B89] to-[#234358] rounded-3xl text-white shadow-lg md:col-span-2 flex flex-col justify-between border border-[#6E9BB8]/40">
                <div>
                    <div class="flex items-center justify-between flex-wrap gap-2">
                        <span class="text-xs uppercase tracking-wider font-bold text-sky-100">TỔNG THU NHẬP THÁNG ${curMonth}/${curYear}</span>
                        <div class="flex items-center gap-1.5">
                            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-white/15 text-white border border-white/25">📅 Nhận lương: ${payout.text}</span>
                            <span class="px-3 py-1 rounded-full text-xs font-bold bg-white/20 text-white backdrop-blur">Rank ${state.salarySettings.rank}</span>
                        </div>
                    </div>
                    <div class="text-3xl md:text-5xl font-extrabold mt-3 tracking-tight font-mono text-white">
                        ${formatCurrency(summary.totalSalary)}
                    </div>
                    <p class="text-xs text-sky-100/90 mt-2">Tính chuẩn theo quy chế MindX & Lương giờ Rank ${state.salarySettings.rank} (${formatCurrency(state.salarySettings.hourlyRate)}/h) • Trả vào <b>${payout.text}</b></p>
                </div>
                <div class="pt-4 border-t border-emerald-700/60 mt-4 flex items-center justify-between text-xs text-emerald-100">
                    <span>Tổng giờ đứng lớp: <b class="font-mono text-sm">${summary.totalHours.toFixed(1)} giờ</b></span>
                    <span>Tổng ca dạy: <b class="font-mono text-sm">${summary.totalSessions} buổi</b></span>
                </div>
            </div>

            <div class="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm flex flex-col justify-between">
                <div class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Cơ cấu buổi dạy</div>
                <div class="space-y-2 text-xs">
                    <div class="flex justify-between items-center p-1.5 rounded-lg bg-slate-50">
                        <span class="text-slate-600">👨‍🏫 Giảng viên LEC:</span>
                        <span class="font-bold text-slate-800">${summary.lecCount} buổi</span>
                    </div>
                    <div class="flex justify-between items-center p-1.5 rounded-lg bg-slate-50">
                        <span class="text-slate-600">🧑‍🏫 Trợ giảng TA:</span>
                        <span class="font-bold text-slate-800">${summary.taCount} buổi</span>
                    </div>
                    <div class="flex justify-between items-center p-1.5 rounded-lg bg-amber-50">
                        <span class="text-amber-800 font-medium">🎯 Ca Trải Nghiệm (Trial):</span>
                        <span class="font-bold text-amber-900">${summary.trialCount} buổi</span>
                    </div>
                    <div class="flex justify-between items-center p-1.5 rounded-lg bg-slate-50">
                        <span class="text-slate-600">🔄 Dạy bù (Make up):</span>
                        <span class="font-bold text-slate-800">${summary.makeupCount} buổi</span>
                    </div>
                </div>
                <div class="pt-2 text-[11px] text-slate-400 italic">
                    * Theo đúng bảng quy chế 3 ảnh
                </div>
            </div>

            <div class="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm space-y-3">
                <div class="text-xs font-bold text-slate-500 uppercase tracking-wider">Cấu hình Rank & Lương giờ</div>
                <div>
                    <label class="block text-[11px] font-semibold text-slate-600 mb-1">Cấp bậc giảng viên:</label>
                    <select id="setting-rank-select" onchange="changeRankSetting(this.value)" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white outline-none">
                        <option value="T0" ${state.salarySettings.rank === 'T0' ? 'selected' : ''}>Rank T0 (70.000đ/h)</option>
                        <option value="T1" ${state.salarySettings.rank === 'T1' ? 'selected' : ''}>Rank T1 (90.000đ/h)</option>
                        <option value="T2" ${state.salarySettings.rank === 'T2' ? 'selected' : ''}>Rank T2 (100.000đ/h)</option>
                        <option value="custom" ${!['T0','T1','T2'].includes(state.salarySettings.rank) ? 'selected' : ''}>Tùy chỉnh mức lương...</option>
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-slate-600 mb-1">Mức lương theo giờ (VNĐ/h):</label>
                    <div class="flex items-center gap-1.5">
                        <input type="number" id="setting-hourly-rate" value="${state.salarySettings.hourlyRate}" step="5000" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold outline-none">
                        <button onclick="saveCustomHourlyRate()" class="px-3 py-2 rounded-xl bg-emerald-800 text-white font-bold text-xs hover:bg-emerald-900 transition-colors">
                            Lưu
                        </button>
                    </div>
                </div>
            </div>
        </div>

        <div class="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden space-y-3 p-6">
            <div class="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 class="font-bold text-base text-slate-800 flex items-center gap-2">
                    <span>📑</span>
                    <span>Bảng Kê Lương Chi Tiết Từng Buổi Trong Tháng ${curMonth}/${curYear}</span>
                </h3>
                <span class="text-xs text-slate-500 font-medium">${summary.sessions.length} ca trực & đứng lớp</span>
            </div>

            ${summary.sessions.length === 0 ? `
                <div class="p-12 text-center text-slate-400 italic">
                    Chưa có buổi dạy nào trong tháng ${curMonth}/${curYear}. Hãy bấm "Lớp Mới" để tạo lịch 14 tuần!
                </div>
            ` : `
                <div class="overflow-x-auto rounded-2xl border border-slate-200">
                    <table class="w-full text-xs text-left">
                        <thead class="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                            <tr>
                                <th class="p-3">Ngày dạy</th>
                                <th class="p-3">Khóa học / Chi nhánh</th>
                                <th class="p-3">Khung giờ</th>
                                <th class="p-3">Số giờ</th>
                                <th class="p-3">Vai trò & Sĩ số</th>
                                <th class="p-3">Quy tắc tính lương</th>
                                <th class="p-3 text-right">Thành tiền</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                            ${summary.sessions.map(s => {
                                const cal = s.salaryCalculation;
                                return `
                                    <tr class="hover:bg-slate-50/80 transition-colors">
                                        <td class="p-3 font-medium">${formatDateVN(s.date)} (${DAY_NAMES[parseDateISO(s.date).getDay()]})</td>
                                        <td class="p-3">
                                            <div class="font-bold text-slate-800">${s.courseTitle || s.title}</div>
                                            <div class="text-[11px] text-slate-500">🏢 ${s.branch || 'MindX'}</div>
                                        </td>
                                        <td class="p-3 font-mono">${s.startTime} - ${s.endTime}</td>
                                        <td class="p-3 font-mono font-bold">${cal.durationHours.toFixed(1)}h</td>
                                        <td class="p-3">
                                            <div class="flex items-center gap-1.5">
                                                <span class="px-2 py-0.5 rounded-full font-bold text-[10px] ${
                                                    s.jobType === 'trial' ? 'bg-amber-100 text-amber-800' :
                                                    s.jobType === 'single' ? 'bg-indigo-100 text-indigo-800' :
                                                    s.role === 'TA' ? 'bg-slate-100 text-slate-700' : 'bg-emerald-100 text-emerald-800'
                                                }">
                                                    ${s.jobType === 'trial' ? '🎯 Trial' : s.jobType === 'single' ? '🔄 Dạy thay' : s.jobType === 'makeup' ? '🔄 Make up' : (s.role === 'TA' ? '🧑‍🏫 TA' : '👨‍🏫 LEC')}
                                                </span>
                                                <span class="text-slate-600 font-medium">${s.studentCount || 1} HS</span>
                                            </div>
                                        </td>
                                        <td class="p-3 text-slate-600">${cal.noteDesc}</td>
                                        <td class="p-3 text-right font-extrabold text-emerald-800 text-sm font-mono">
                                            ${formatCurrency(cal.salary)}
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                        <tfoot class="bg-emerald-50 text-emerald-950 font-bold border-t border-emerald-200 text-xs">
                            <tr>
                                <td colspan="3" class="p-3 text-left uppercase tracking-wider">TỔNG CỘNG THU NHẬP THÁNG ${curMonth}/${curYear}:</td>
                                <td class="p-3 font-mono text-sm">${summary.totalHours.toFixed(1)}h</td>
                                <td colspan="2"></td>
                                <td class="p-3 text-right font-black text-base text-emerald-800 font-mono">
                                    ${formatCurrency(summary.totalSalary)}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            `}
        </div>
    `;
}

function changeRankSetting(rank) {
    state.salarySettings.rank = rank;
    if (rank === 'T0') state.salarySettings.hourlyRate = 70000;
    else if (rank === 'T1') state.salarySettings.hourlyRate = 90000;
    else if (rank === 'T2') state.salarySettings.hourlyRate = 100000;
    
    saveStorage();
    renderCurrentView();
    showToast(`Đã chuyển sang Rank ${rank} (${formatCurrency(state.salarySettings.hourlyRate)}/giờ)`, 'success');
}

function saveCustomHourlyRate() {
    const input = document.getElementById('setting-hourly-rate');
    if (!input) return;
    const rate = Number(input.value);
    if (rate > 0) {
        state.salarySettings.hourlyRate = rate;
        saveStorage();
        renderCurrentView();
        showToast(`Đã lưu mức lương theo giờ: ${formatCurrency(rate)}/giờ!`, 'success');
    }
}

// Render Danh Sách Các Lớp Học Đã Tạo
function renderTeachingCoursesList() {
    const listContainer = document.getElementById('courses-list-container');
    if (!listContainer) return;
    listContainer.innerHTML = '';

    const singleSessions = state.sessions
        .filter(s => s.isSingleSession)
        .sort((a, b) => b.date.localeCompare(a.date));

    if (singleSessions.length > 0) {
        const trialCard = document.createElement('div');
        trialCard.className = 'p-5 bg-amber-50/50 rounded-3xl border border-amber-200 shadow-sm space-y-3';
        let totalTrialSum = 0;
        const rowsHtml = singleSessions.map(s => {
            const cal = calculateSessionSalary(s, state.salarySettings.hourlyRate);
            totalTrialSum += cal.salary;
            return `
                <div class="p-3 bg-white rounded-2xl border border-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="font-bold text-slate-800">${s.title}</span>
                            <span class="px-2 py-0.5 rounded-full ${s.jobType === 'trial' ? 'bg-orange-100 text-orange-900' : 'bg-indigo-100 text-indigo-900'} font-bold text-[11px]">${s.jobType === 'trial' ? '🎯 Buổi Trial Lẻ' : `🔄 Dạy Thay (${s.role || 'LEC'})`}</span>
                            <span class="font-bold text-emerald-800 font-mono">💰 ${formatCurrency(cal.salary)}</span>
                        </div>
                        <div class="text-slate-500 mt-1 flex flex-wrap gap-3">
                            <span>📅 <b>${formatDateVN(s.date)}</b> (${DAY_NAMES[parseDateISO(s.date).getDay()]})</span>
                            <span>⏰ ${s.startTime} - ${s.endTime}</span>
                            <span>🏢 ${s.branch || 'MindX'}</span>
                            <span>👥 ${s.trialStudents || s.studentCount || 1} HS</span>
                        </div>
                    </div>
                    <button onclick="deleteSingleSession('${s.id}')" class="self-end sm:self-center px-3 py-1.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 font-bold transition-colors">
                        Xóa
                    </button>
                </div>
            `;
        }).join('');

        trialCard.innerHTML = `
            <div class="flex items-center justify-between pb-2 border-b border-amber-200/70">
                <div class="flex items-center gap-2">
                    <span class="text-lg">🎯</span>
                    <h4 class="font-extrabold text-amber-950 text-sm">Các Buổi Lẻ Đã Lưu (Trial & Dạy Thay: ${singleSessions.length} buổi)</h4>
                </div>
                <span class="font-extrabold font-mono text-emerald-800 text-sm">Tổng: ${formatCurrency(totalTrialSum)}</span>
            </div>
            <div class="space-y-2">${rowsHtml}</div>
        `;
        listContainer.appendChild(trialCard);
    }

    if (state.courses.length === 0 && singleSessions.length === 0) {
        listContainer.innerHTML = `
            <div class="p-12 text-center text-slate-400 bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                <span class="text-4xl block mb-2">📚</span>
                <p class="font-bold text-slate-700">Chưa có lớp học nào được tạo.</p>
                <p class="text-xs text-slate-400 mt-1">Bấm nút "Lớp Mới", "+ Buổi Trial" hoặc điền form bên trên để tự động tính tiền lương!</p>
            </div>
        `;
        return;
    }

    state.courses.forEach(c => {
        const courseSessions = state.sessions.filter(s => s.courseId === c.id);
        const dangerSessions = courseSessions.filter(s => s.status === 'danger');
        const warnSessions = courseSessions.filter(s => s.status === 'warning');
        const safeSessions = courseSessions.filter(s => s.status === 'safe');

        let totalCourseSalary = 0;
        courseSessions.forEach(s => {
            const cal = calculateSessionSalary(s, state.salarySettings.hourlyRate);
            totalCourseSalary += cal.salary;
        });

        const card = document.createElement('div');
        card.className = 'p-6 bg-white rounded-3xl border border-slate-200/90 shadow-sm hover:shadow-md transition-all space-y-4';

        card.innerHTML = `
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-lg font-extrabold text-slate-800">${c.title}</span>
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            c.jobType === 'trial' ? 'bg-amber-100 text-amber-800' :
                            c.role === 'TA' ? 'bg-slate-100 text-slate-700' : 'bg-emerald-100 text-emerald-800'
                        }">
                            ${c.jobType === 'trial' ? '🎯 Ca Trial' : c.jobType === 'makeup' ? '🔄 Dạy bù' : (c.role === 'TA' ? '🧑‍🏫 Trợ Giảng TA' : '👨‍🏫 Giảng Viên LEC')}
                        </span>
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
                            👥 ${c.studentCount || 1} học viên
                        </span>
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono">
                            💰 ${formatCurrency(totalCourseSalary)} / ${courseSessions.length} buổi (Tuần ${c.startWeek || 1}→${c.weeksCount || (c.role === 'TA' ? 13 : 15)})
                        </span>
                    </div>
                    <div class="text-xs text-slate-500 mt-1.5 flex flex-wrap items-center gap-4">
                        <span>🏢 Chi nhánh: <b>${c.branch || 'MindX'}</b></span>
                        <span>📅 Bắt đầu: <b>${formatDateVN(c.startDate)}</b></span>
                        <span>⏰ ${DAY_NAMES[c.dayOfWeek]} (${c.startTime} - ${c.endTime})</span>
                    </div>
                </div>
                <div class="flex items-center gap-2 self-end md:self-auto">
                    <button onclick="toggleCourseSessionsTable('${c.id}')" class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors">
                        Xem ${courseSessions.length} buổi
                    </button>
                    <button onclick="deleteCourse('${c.id}')" class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-50 text-red-600 hover:bg-red-100 transition-colors" title="Xóa toàn bộ khóa học">
                        Xóa
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-3 gap-2.5 text-center text-xs">
                <div class="p-2.5 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-900">
                    <span class="font-extrabold text-lg block font-mono">${safeSessions.length}</span>
                    <span class="text-emerald-700 font-medium">Buổi an toàn</span>
                </div>
                <div class="p-2.5 rounded-2xl bg-purple-50 border border-purple-100 text-purple-900">
                    <span class="font-extrabold text-lg block font-mono">${warnSessions.length}</span>
                    <span class="text-purple-700 font-medium">Trùng 14/30 ÂL (Giờ an toàn)</span>
                </div>
                <div class="p-2.5 rounded-2xl ${dangerSessions.length > 0 ? 'bg-red-50 border-2 border-red-300 text-red-800 font-bold' : 'bg-slate-50 text-slate-500'}">
                    <span class="font-extrabold text-lg block font-mono text-red-600">${dangerSessions.length}</span>
                    <span class="font-medium">Xung đột 30p</span>
                </div>
            </div>

            <div id="table-sessions-${c.id}" class="hidden pt-2">
                <div class="overflow-x-auto rounded-2xl border border-slate-200">
                    <table class="w-full text-xs text-left">
                        <thead class="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                            <tr>
                                <th class="p-3">Tuần</th>
                                <th class="p-3">Ngày Dương</th>
                                <th class="p-3">Ngày Âm</th>
                                <th class="p-3">Khung giờ</th>
                                <th class="p-3">Tiền lương</th>
                                <th class="p-3">Trạng thái (Đệm 30p)</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                            ${renderSessionsRows(courseSessions)}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        listContainer.appendChild(card);
    });
}

function toggleCourseSessionsTable(courseId) {
    const el = document.getElementById(`table-sessions-${courseId}`);
    if (el) {
        el.classList.toggle('hidden');
    }
}

function renderSessionsRows(sessionsList) {
    return sessionsList.map(s => {
        let rowClass = 'hover:bg-slate-50/70 transition-colors';
        let badge = '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">An toàn</span>';

        if (s.status === 'danger') {
            rowClass = 'bg-red-50/90 text-red-950 border-l-4 border-l-red-500 font-medium';
            badge = `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white animate-pulse">⚠️ XUNG ĐỘT: ${s.statusMessage}</span>`;
        } else if (s.status === 'warning') {
            rowClass = 'bg-purple-50/40 text-purple-900 border-l-4 border-l-purple-400';
            badge = `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-purple-100 text-purple-800">📿 ${s.statusMessage}</span>`;
        }

        const cal = s.salaryInfo || calculateSessionSalary(s, state.salarySettings.hourlyRate);

        return `
            <tr class="${rowClass}">
                <td class="p-3 font-bold">Tuần ${s.weekNumber}</td>
                <td class="p-3">${formatDateVN(s.date)} (${DAY_NAMES[parseDateISO(s.date).getDay()]})</td>
                <td class="p-3">
                    <span class="font-semibold ${s.isDay14OrEnd ? 'text-purple-700 font-bold underline' : 'text-slate-600'}">
                        ${s.lunarDesc || s.lunarDay + ' ÂL'}
                    </span>
                </td>
                <td class="p-3 font-mono font-medium">${s.startTime} - ${s.endTime}</td>
                <td class="p-3 font-bold font-mono text-emerald-800">
                    ${formatCurrency(cal.salary)}
                    <span class="block text-[10px] text-slate-500 font-normal">${cal.noteDesc}</span>
                </td>
                <td class="p-3">${badge}</td>
            </tr>
        `;
    }).join('');
}

function deleteCourse(courseId) {
    if (confirm('Bạn có chắc chắn muốn xóa toàn bộ 14 tuần của khóa học này không?')) {
        state.courses = state.courses.filter(c => c.id !== courseId);
        state.sessions = state.sessions.filter(s => s.courseId !== courseId);
        saveStorage();
        renderCurrentView();
        showToast('Đã xóa khóa học thành công!', 'info');
    }
}

// Render Agenda
function renderAgendaView() {
    const container = document.getElementById('agenda-list-container');
    if (!container) return;
    container.innerHTML = '';

    const curYear = state.currentDate.getFullYear();
    const curMonth = state.currentDate.getMonth() + 1;
    const events = getEventsForMonth(curYear, curMonth);

    if (events.length === 0) {
        container.innerHTML = `
            <div class="p-12 text-center text-slate-400 bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                <p>Không có sự kiện nào trong tháng ${curMonth}/${curYear} phù hợp với bộ lọc.</p>
            </div>
        `;
        return;
    }

    const grouped = {};
    events.forEach(ev => {
        if (!grouped[ev.date]) grouped[ev.date] = [];
        grouped[ev.date].push(ev);
    });

    const sortedDates = Object.keys(grouped).sort();

    sortedDates.forEach(dateStr => {
        const dayEvs = grouped[dateStr];
        const dateObj = parseDateISO(dateStr);
        const dayCard = document.createElement('div');
        dayCard.className = 'p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm space-y-3';

        let lunarInfo = '';
        if (window.AmLich) {
            const l = window.AmLich.convertSolar2Lunar(dateObj.getDate(), dateObj.getMonth() + 1, dateObj.getFullYear(), 7.0);
            const totalDays = window.AmLich.getDaysInLunarMonth(l[1], l[2], l[3]);
            lunarInfo = `Ngày ${l[0]}/${l[1]} ÂL ${l[0] === 14 || l[0] === totalDays ? ' (Khóa Lễ Sám Hối)' : ''}`;
        }

        let evListHtml = '';
        dayEvs.forEach(ev => {
            let badgeBg = 'bg-slate-100 text-slate-700';
            let icon = '•';
            let extraMoney = '';

            if (ev.type === 'phong_sanh') { badgeBg = 'bg-emerald-100 text-emerald-900 font-bold'; icon = '🕊️'; }
            else if (ev.type === 'sam_hoi') { badgeBg = 'bg-purple-100 text-purple-800'; icon = '📿'; }
            else if (ev.category === 'teaching') { 
                badgeBg = 'bg-blue-100 text-blue-800'; 
                icon = ev.jobType === 'trial' ? '🎯' : '📚'; 
                if (ev.salaryInfo) {
                    extraMoney = `<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold font-mono text-xs">${formatCurrency(ev.salaryInfo.salary)}</span>`;
                }
            }
            else if (ev.category === 'personal') { badgeBg = 'bg-amber-100 text-amber-800'; icon = '📌'; }

            evListHtml += `
                <div class="flex items-center justify-between p-3 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-colors">
                    <div class="flex items-center gap-3">
                        <span class="text-lg">${icon}</span>
                        <div>
                            <div class="font-bold text-slate-800 text-sm">${ev.title}</div>
                            <div class="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                                <span class="font-mono font-bold text-slate-700">${ev.startTime} - ${ev.endTime}</span>
                                ${ev.branch ? `<span>🏢 ${ev.branch}</span>` : ''}
                                ${ev.studentCount ? `<span>👥 ${ev.studentCount} HS</span>` : ''}
                            </div>
                        </div>
                    </div>
                    <div class="flex items-center gap-2">
                        ${extraMoney}
                        <span class="px-2.5 py-1 rounded-full text-xs font-semibold ${badgeBg}">
                            ${ev.category === 'lunar' ? (ev.type === 'phong_sanh' ? 'Phóng Sanh' : 'Sám Hối') : ev.category === 'teaching' ? (ev.jobType === 'trial' ? 'Trial' : 'Dạy Học') : 'Cá Nhân'}
                        </span>
                        ${ev.category === 'personal' ? `
                            <button onclick="deletePersonalEvent('${ev.id}')" class="text-slate-400 hover:text-red-600 p-1.5 rounded-lg transition-colors text-xs" title="Xóa sự kiện">
                                🗑️
                            </button>
                        ` : ''}
                    </div>
                </div>
            `;
        });

        dayCard.innerHTML = `
            <div class="flex items-center justify-between pb-2 border-b border-slate-100">
                <div class="flex items-baseline gap-2">
                    <span class="font-extrabold text-slate-800 text-base">${getDayOfWeekName(dateObj)}, ${formatDateVN(dateStr)}</span>
                    <span class="text-xs font-semibold text-emerald-800">(${lunarInfo})</span>
                </div>
                <button onclick="openDayDetailModal('${dateStr}')" class="text-xs font-bold text-emerald-800 hover:underline">
                    Xem / Thêm mới
                </button>
            </div>
            <div class="space-y-2">
                ${evListHtml}
            </div>
        `;

        container.appendChild(dayCard);
    });
}

function deletePersonalEvent(eventId) {
    if (confirm('Bạn có chắc chắn muốn xóa sự kiện cá nhân này không?')) {
        state.personalEvents = state.personalEvents.filter(e => e.id !== eventId);
        saveStorage();
        renderCurrentView();
        showToast('Đã xóa sự kiện thành công!', 'info');
    }
}

// =========================================================================
// 9. MODAL CHI TIẾT NGÀY & THÊM SỰ KIỆN CÁ NHÂN
// =========================================================================

function openDayDetailModal(dateStr) {
    state.selectedDate = dateStr;
    const modal = document.getElementById('day-detail-modal');
    if (!modal) return;

    const dateObj = parseDateISO(dateStr);
    const dayCanChi = window.AmLich ? window.AmLich.getDayCanChi(dateObj.getDate(), dateObj.getMonth() + 1, dateObj.getFullYear()) : '';
    const lunar = window.AmLich ? window.AmLich.convertSolar2Lunar(dateObj.getDate(), dateObj.getMonth() + 1, dateObj.getFullYear(), 7.0) : [1, 1, 2026, 0];
    const totalDays = window.AmLich ? window.AmLich.getDaysInLunarMonth(lunar[1], lunar[2], lunar[3]) : 30;

    document.getElementById('modal-date-title').textContent = `${getDayOfWeekName(dateObj)}, ngày ${formatDateVN(dateStr)}`;
    document.getElementById('modal-lunar-title').textContent = `Ngày ${lunar[0]} tháng ${lunar[1]} ÂL (Ngày ${dayCanChi}) ${lunar[0] === 14 || lunar[0] === totalDays ? '• Ngày Khóa Lễ Sám Hối' : ''}`;

    document.getElementById('personal-event-date').value = dateStr;
    renderModalEventsList(dateStr);
    modal.classList.remove('hidden');
}

function closeDayDetailModal() {
    const modal = document.getElementById('day-detail-modal');
    if (modal) modal.classList.add('hidden');
    const alertBox = document.getElementById('personal-conflict-alert');
    if (alertBox) alertBox.classList.add('hidden');
}

function renderModalEventsList(dateStr) {
    const listEl = document.getElementById('modal-events-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    const events = getAllRawEventsForDate(dateStr);

    if (events.length === 0) {
        listEl.innerHTML = '<div class="text-xs text-slate-400 italic py-2">Chưa có sự kiện nào trong ngày này.</div>';
        return;
    }

    events.forEach(ev => {
        const item = document.createElement('div');
        item.className = 'p-3.5 rounded-2xl border border-slate-200 bg-white flex items-center justify-between text-xs space-y-1';

        let typeBadge = '';
        let moneyTag = '';
        if (ev.type === 'phong_sanh') typeBadge = '<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold">Phóng Sanh (05:00 - 08:00)</span>';
        else if (ev.type === 'sam_hoi') typeBadge = '<span class="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 font-semibold">Sám Hối (16:00 - 20:00)</span>';
        else if (ev.category === 'teaching') {
            typeBadge = `<span class="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold">${ev.jobType === 'trial' ? 'Ca Trial' : (ev.role === 'TA' ? 'Trợ Giảng TA' : 'Giảng Viên LEC')}</span>`;
            if (ev.salaryInfo) {
                moneyTag = `<span class="font-extrabold text-emerald-800 font-mono text-sm">${formatCurrency(ev.salaryInfo.salary)}</span> <span class="text-slate-500 font-normal">(${ev.salaryInfo.noteDesc})</span>`;
            }
        }
        else if (ev.category === 'personal') typeBadge = '<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">Cá Nhân</span>';

        const canDelete = (ev.category === 'personal' || ev.category === 'teaching');
        const canEdit = (ev.category === 'personal' || ev.category === 'teaching');
        const branchOptions = [
            'MindX Hải Thượng Lãn Ông (39HTLO)',
            'MindX Phú Mỹ Hưng (490PTB)',
            'MindX Đường 3 Tháng 2 (6183/2)',
            'MindX Him Lam (165-167NTT)',
            'MindX Phạm Ngũ Lão (343PNL)',
            'MindX Online'
        ];

        item.className = 'p-3.5 rounded-2xl border border-slate-200 bg-white text-xs space-y-2';
        item.innerHTML = `
            <div class="flex items-start justify-between gap-2">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="font-bold text-slate-800 text-sm">${ev.title}</span>
                        ${typeBadge}
                    </div>
                    <div class="text-slate-600 font-mono mt-1">⏰ Khung giờ: <b>${ev.startTime} - ${ev.endTime}</b></div>
                    ${ev.branch ? `<div class="text-xs text-slate-500">🏢 Chi nhánh: <b>${ev.branch}</b> • Sĩ số: <b>${ev.studentCount || 1} HS</b></div>` : ''}
                    ${ev.location && ev.category === 'personal' ? `<div class="text-xs text-slate-500">📍 ${ev.location}</div>` : ''}
                    ${ev.note ? `<div class="text-[11px] text-slate-500 italic">📝 ${ev.note}</div>` : ''}
                    ${moneyTag ? `<div class="mt-1.5 text-xs text-slate-700 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-100">💰 Lương: ${moneyTag}</div>` : ''}
                </div>
                ${(canEdit || canDelete) ? `
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                        ${canEdit ? `
                            <button type="button" onclick="toggleEditModalEvent('${ev.id}')" class="px-2.5 py-1.5 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-bold transition-colors border border-sky-200">
                                ✏️ Sửa
                            </button>
                        ` : ''}
                        ${canDelete ? `
                            <button type="button" onclick="${ev.category === 'personal' ? `deletePersonalEvent('${ev.id}')` : `deleteSingleSession('${ev.id}')`}; renderModalEventsList('${dateStr}');" class="px-2.5 py-1.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold transition-colors border border-red-200">
                                Xóa
                            </button>
                        ` : ''}
                    </div>
                ` : ''}
            </div>
            ${canEdit ? `
                <div id="edit-panel-${ev.id}" class="hidden pt-3 mt-2 border-t border-slate-100 space-y-2.5 bg-slate-50/70 p-3 rounded-xl">
                    <div class="text-[11px] font-bold text-sky-800 uppercase tracking-wider">Chỉnh sửa thông tin</div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div class="sm:col-span-2">
                            <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Tiêu đề</label>
                            <input type="text" id="edit-title-${ev.id}" value="${(ev.title || '').replace(/"/g, '&quot;')}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white outline-none focus:ring-2 focus:ring-sky-500">
                        </div>
                        <div>
                            <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Giờ bắt đầu (24h)</label>
                            <input type="time" id="edit-start-${ev.id}" value="${ev.startTime}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono bg-white outline-none focus:ring-2 focus:ring-sky-500">
                        </div>
                        <div>
                            <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Giờ kết thúc (24h)</label>
                            <input type="time" id="edit-end-${ev.id}" value="${ev.endTime}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono bg-white outline-none focus:ring-2 focus:ring-sky-500">
                        </div>
                        ${ev.category === 'teaching' ? `
                            <div>
                                <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Chi nhánh</label>
                                <select id="edit-branch-${ev.id}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white outline-none">
                                    ${branchOptions.map(b => `<option value="${b}" ${ev.branch === b ? 'selected' : ''}>${b}</option>`).join('')}
                                    ${ev.branch && !branchOptions.includes(ev.branch) ? `<option value="${ev.branch}" selected>${ev.branch}</option>` : ''}
                                </select>
                            </div>
                            <div>
                                <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Sĩ số (HS)</label>
                                <input type="number" id="edit-students-${ev.id}" value="${ev.studentCount || 1}" min="1" max="50" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono bg-white outline-none">
                            </div>
                            ${ev.jobType !== 'trial' ? `
                                <div>
                                    <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Vai trò</label>
                                    <select id="edit-role-${ev.id}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white outline-none">
                                        <option value="LEC" ${ev.role !== 'TA' ? 'selected' : ''}>Giảng viên (LEC)</option>
                                        <option value="TA" ${ev.role === 'TA' ? 'selected' : ''}>Trợ giảng (TA)</option>
                                    </select>
                                </div>
                            ` : `
                                <div>
                                    <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Hình thức Trial</label>
                                    <select id="edit-trial-type-${ev.id}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white outline-none">
                                        <option value="offline_normal" ${ev.trialType === 'offline_normal' ? 'selected' : ''}>Offline (80k + 30k/HS)</option>
                                        <option value="online_per_student_40k" ${ev.trialType === 'online_per_student_40k' ? 'selected' : ''}>Online theo sĩ số (40k/bé)</option>
                                        <option value="offline_cancel_arrived_50k" ${ev.trialType === 'offline_cancel_arrived_50k' ? 'selected' : ''}>Offline hủy trực 30p (50k)</option>
                                        <option value="offline_cancel_full_80k" ${ev.trialType === 'offline_cancel_full_80k' ? 'selected' : ''}>Offline hủy trực 3h (80k)</option>
                                        <option value="offline_cancel_none" ${ev.trialType === 'offline_cancel_none' ? 'selected' : ''}>Offline hủy chưa đến (0đ)</option>
                                        <option value="online_1hs_40k" ${ev.trialType === 'online_1hs_40k' ? 'selected' : ''}>Online 1 HS (40k)</option>
                                        <option value="online_2hs_60k" ${ev.trialType === 'online_2hs_60k' ? 'selected' : ''}>Online 2 HS (60k)</option>
                                        <option value="online_3hs_80k" ${ev.trialType === 'online_3hs_80k' ? 'selected' : ''}>Online 3 HS (80k)</option>
                                        <option value="online_cancel_40k" ${ev.trialType === 'online_cancel_40k' ? 'selected' : ''}>Online hủy sát giờ (40k)</option>
                                    </select>
                                </div>
                            `}
                        ` : `
                            <div class="sm:col-span-2">
                                <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Địa điểm</label>
                                <input type="text" id="edit-location-${ev.id}" value="${(ev.location || '').replace(/"/g, '&quot;')}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white outline-none">
                            </div>
                        `}
                        <div class="${ev.category === 'teaching' ? '' : 'sm:col-span-2'}">
                            <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Ghi chú</label>
                            <input type="text" id="edit-note-${ev.id}" value="${(ev.note || '').replace(/"/g, '&quot;')}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white outline-none">
                        </div>
                    </div>
                    <div class="flex items-center justify-end gap-2 pt-1">
                        <button type="button" onclick="toggleEditModalEvent('${ev.id}')" class="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 font-semibold text-xs hover:bg-slate-100">Hủy</button>
                        <button type="button" onclick="saveEditedModalEvent('${ev.id}', '${ev.category}', '${dateStr}')" class="px-3.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs shadow-sm">💾 Lưu thay đổi</button>
                    </div>
                </div>
            ` : ''}
        `;
        listEl.appendChild(item);
    });
}

function toggleEditModalEvent(eventId) {
    const panel = document.getElementById(`edit-panel-${eventId}`);
    if (panel) panel.classList.toggle('hidden');
}

function saveEditedModalEvent(eventId, category, dateStr) {
    const title = document.getElementById(`edit-title-${eventId}`)?.value.trim();
    const startTime = document.getElementById(`edit-start-${eventId}`)?.value;
    const endTime = document.getElementById(`edit-end-${eventId}`)?.value;
    const note = document.getElementById(`edit-note-${eventId}`)?.value.trim() || '';

    if (!title || !startTime || !endTime) {
        alert('Vui lòng nhập đầy đủ tiêu đề và khung giờ!');
        return;
    }
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
        alert('Giờ kết thúc phải sau giờ bắt đầu!');
        return;
    }

    const candidate = { id: eventId, date: dateStr, startTime, endTime, title };
    const conflicts = validateEventConflicts(candidate, getAllRawEventsForDate(dateStr), eventId);
    if (conflicts.length > 0) {
        alert(`Xung đột quy tắc 30 phút với: ${conflicts[0].conflictingWith.title} (${conflicts[0].conflictingWith.startTime} - ${conflicts[0].conflictingWith.endTime})`);
        return;
    }

    if (category === 'personal') {
        const idx = state.personalEvents.findIndex(e => e.id === eventId);
        if (idx === -1) return;
        const location = document.getElementById(`edit-location-${eventId}`)?.value.trim() || '';
        state.personalEvents[idx] = {
            ...state.personalEvents[idx],
            title,
            startTime,
            endTime,
            location,
            note
        };
    } else if (category === 'teaching') {
        const idx = state.sessions.findIndex(s => s.id === eventId);
        if (idx === -1) return;
        const branch = document.getElementById(`edit-branch-${eventId}`)?.value || state.sessions[idx].branch;
        const studentCount = Math.max(1, Number(document.getElementById(`edit-students-${eventId}`)?.value) || 1);
        const roleEl = document.getElementById(`edit-role-${eventId}`);
        const trialTypeEl = document.getElementById(`edit-trial-type-${eventId}`);

        const updated = {
            ...state.sessions[idx],
            title,
            courseTitle: state.sessions[idx].isSingleSession ? title : state.sessions[idx].courseTitle,
            startTime,
            endTime,
            branch,
            location: branch,
            studentCount,
            trialStudents: studentCount,
            role: roleEl ? roleEl.value : state.sessions[idx].role,
            trialType: trialTypeEl ? trialTypeEl.value : state.sessions[idx].trialType,
            note,
            status: 'safe',
            statusMessage: 'Lịch học an toàn'
        };
        updated.salaryInfo = calculateSessionSalary(updated, state.salarySettings.hourlyRate);
        state.sessions[idx] = updated;
    }

    saveStorage();
    renderCurrentView();
    renderModalEventsList(dateStr);
    showToast('Đã cập nhật thông tin sự kiện!', 'success');
}

window.toggleEditModalEvent = toggleEditModalEvent;
window.saveEditedModalEvent = saveEditedModalEvent;

function setupPersonalEventValidation() {
    const dateInput = document.getElementById('personal-event-date');
    const startInput = document.getElementById('personal-event-start');
    const endInput = document.getElementById('personal-event-end');
    const alertBox = document.getElementById('personal-conflict-alert');
    const submitBtn = document.getElementById('btn-submit-personal');

    function checkLive() {
        const date = dateInput.value;
        const start = startInput.value;
        const end = endInput.value;

        if (!date || !start || !end) {
            alertBox.classList.add('hidden');
            submitBtn.disabled = false;
            return;
        }

        const sMin = timeToMinutes(start);
        const eMin = timeToMinutes(end);

        if (eMin <= sMin) {
            alertBox.className = 'p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 block';
            alertBox.innerHTML = '<b>Lỗi thời gian:</b> Giờ kết thúc phải sau giờ bắt đầu!';
            submitBtn.disabled = true;
            return;
        }

        const candidate = {
            id: 'temp-personal',
            date,
            startTime: start,
            endTime: end,
            title: 'Sự kiện đang nhập'
        };

        const existingInDay = getAllRawEventsForDate(date);
        const conflicts = validateEventConflicts(candidate, existingInDay);

        if (conflicts.length > 0) {
            alertBox.className = 'p-3.5 rounded-2xl bg-red-50 border-2 border-red-300 text-xs text-red-800 block space-y-1.5 shadow-sm';
            let conflictMsg = `
                <div class="font-bold text-red-700 flex items-center gap-1.5 text-sm">
                    <span>🚫</span>
                    <span>CẢNH BÁO XUNG ĐỘT (QUY TẮC ĐỆM 30 PHÚT)</span>
                </div>
                <p>Khung giờ <b>${start} - ${end}</b> vi phạm với các lịch sau trong ngày:</p>
                <ul class="list-disc list-inside space-y-1 pl-1">
            `;
            conflicts.forEach(c => {
                conflictMsg += `
                    <li>
                        <b>${c.conflictingWith.title}</b> (${c.conflictingWith.startTime} - ${c.conflictingWith.endTime}):
                        <span class="text-red-600 font-medium">${c.description}</span>
                    </li>
                `;
            });
            conflictMsg += `
                </ul>
                <p class="font-semibold text-red-800 mt-1">Vui lòng chọn khung giờ khác đảm bảo cách tối thiểu 30 phút!</p>
            `;
            alertBox.innerHTML = conflictMsg;
            submitBtn.disabled = true;
            submitBtn.classList.add('opacity-50', 'cursor-not-allowed');
        } else {
            alertBox.className = 'p-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 block';
            alertBox.innerHTML = '✅ <b>Hợp lệ:</b> Khung giờ an toàn, cách tất cả các sự kiện khác tối thiểu 30 phút.';
            submitBtn.disabled = false;
            submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
        }
    }

    [dateInput, startInput, endInput].forEach(inp => {
        if (inp) {
            inp.addEventListener('input', checkLive);
            inp.addEventListener('change', checkLive);
        }
    });
}

function handleAddPersonalEvent(e) {
    e.preventDefault();
    const title = document.getElementById('personal-event-title').value.trim();
    const date = document.getElementById('personal-event-date').value;
    const startTime = document.getElementById('personal-event-start').value;
    const endTime = document.getElementById('personal-event-end').value;
    const location = document.getElementById('personal-event-location').value.trim();
    const note = document.getElementById('personal-event-note').value.trim();

    if (!title || !date || !startTime || !endTime) {
        alert('Vui lòng điền đầy đủ các thông tin bắt buộc!');
        return;
    }

    const candidate = {
        id: 'evt-' + Date.now(),
        title,
        date,
        startTime,
        endTime,
        location,
        note,
        createdAt: new Date().toISOString()
    };

    const existingInDay = getAllRawEventsForDate(date);
    const conflicts = validateEventConflicts(candidate, existingInDay);

    if (conflicts.length > 0) {
        alert('Không thể lưu! Khung giờ bị xung đột với sự kiện khác theo quy tắc 30 phút.');
        return;
    }

    state.personalEvents.push(candidate);
    saveStorage();
    renderCurrentView();
    renderModalEventsList(date);

    document.getElementById('personal-event-title').value = '';
    document.getElementById('personal-event-location').value = '';
    document.getElementById('personal-event-note').value = '';

    showToast('Đã thêm sự kiện cá nhân thành công!', 'success');
    notifyTelegramOnNewPersonalEvent(candidate);
}

// =========================================================================
// 10. TẠO & XÁC NHẬN LỊCH DẠY HỌC 14 TUẦN
// =========================================================================

let pendingCourseData = null;

function handleGenerateTeachingSchedule(e) {
    e.preventDefault();
    const title = document.getElementById('teach-title').value.trim();
    const branch = document.getElementById('teach-branch').value.trim();
    const studentCount = document.getElementById('teach-student-count').value;
    const startDate = document.getElementById('teach-start-date').value;
    const dayOfWeek = document.getElementById('teach-day-of-week').value;
    const startTime = document.getElementById('teach-start-time').value;
    const endTime = document.getElementById('teach-end-time').value;
    const location = document.getElementById('teach-location').value.trim() || branch;
    const note = document.getElementById('teach-note').value.trim();

    const role = document.getElementById('teach-role').value;
    const jobType = document.getElementById('teach-job-type').value;
    const trialType = document.getElementById('teach-trial-type').value;
    const startWeek = Number(document.getElementById('teach-start-week')?.value) || 1;

    if (!title || !startDate || dayOfWeek === '' || !startTime || !endTime) {
        alert('Vui lòng điền đầy đủ thông tin khóa học!');
        return;
    }

    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
        alert('Giờ kết thúc phải sau giờ bắt đầu!');
        return;
    }

    const result = previewTeachingSchedule({
        title,
        branch,
        studentCount,
        startDate,
        dayOfWeek,
        startTime,
        endTime,
        location,
        note,
        role,
        jobType,
        trialType,
        trialStudents: studentCount,
        startWeek
    });

    pendingCourseData = result;

    const previewContainer = document.getElementById('teach-preview-container');
    const previewModal = document.getElementById('teach-preview-modal');
    if (!previewContainer || !previewModal) return;

    const dangerCount = result.sessions.filter(s => s.status === 'danger').length;

    let bannerHtml = '';
    if (dangerCount > 0) {
        bannerHtml = `
            <div class="p-4 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 space-y-1">
                <div class="font-bold text-sm flex items-center gap-2 text-red-700">
                    <span class="text-lg">⚠️</span>
                    <span>PHÁT HIỆN ${dangerCount} BUỔI HỌC BỊ XUNG ĐỘT (QUY TẮC 30 PHÚT)</span>
                </div>
                <p class="text-xs">
                    Có ${dangerCount} buổi học trùng hoặc cách giờ Sám hối / Phóng sanh / Sự kiện khác dưới 30 phút. Các dòng vi phạm được tô đỏ bên dưới.
                </p>
            </div>
        `;
    } else {
        bannerHtml = `
            <div class="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 flex items-center gap-3">
                <span class="text-2xl">🎉</span>
                <div>
                    <div class="font-bold text-sm text-emerald-800">${result.isSingleOnly ? 'BUỔI DẠY THAY (1 BUỔI ĐƠN) AN TOÀN!' : `TẤT CẢ ${result.sessions.length} BUỔI HỌC ĐỀU AN TOÀN!`}</div>
                    <p class="text-xs text-emerald-700">Khung giờ dạy đã chọn hoàn toàn hợp lệ và cách các sự kiện tối thiểu 30 phút.</p>
                </div>
            </div>
        `;
    }

    previewContainer.innerHTML = `
        ${bannerHtml}
        <div class="overflow-x-auto rounded-2xl border border-slate-200 mt-4">
            <table class="w-full text-xs text-left">
                <thead class="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                        <th class="p-3">Tuần</th>
                        <th class="p-3">Ngày Dương</th>
                        <th class="p-3">Ngày Âm</th>
                        <th class="p-3">Giờ dạy</th>
                        <th class="p-3">Tiền Lương Ước Tính</th>
                        <th class="p-3">Trạng thái (Đệm 30p)</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                    ${renderSessionsRows(result.sessions)}
                </tbody>
            </table>
        </div>
    `;

    previewModal.classList.remove('hidden');
}

function confirmSaveTeachingCourse() {
    if (!pendingCourseData) return;

    const savedCourseData = pendingCourseData;
    if (!savedCourseData.isSingleOnly && savedCourseData.course) {
        state.courses.push(savedCourseData.course);
        saveCustomTimePresetIfNew(savedCourseData.course.startTime, savedCourseData.course.endTime);
    } else if (savedCourseData.sessions && savedCourseData.sessions[0]) {
        saveCustomTimePresetIfNew(savedCourseData.sessions[0].startTime, savedCourseData.sessions[0].endTime);
    }
    state.sessions.push(...savedCourseData.sessions);
    saveStorage();

    closeTeachPreviewModal();
    renderCurrentView();

    const itemTitle = savedCourseData.isSingleOnly
        ? savedCourseData.sessions[0]?.courseTitle
        : savedCourseData.course?.title;
    const countLabel = savedCourseData.isSingleOnly
        ? '1 buổi đơn (Dạy thay)'
        : `${savedCourseData.sessions.length} buổi`;
    showToast(`Đã lưu thành công ${countLabel} cho "${itemTitle}"!`, 'success');
    notifyTelegramOnNewCourse(savedCourseData);
    pendingCourseData = null;

    document.getElementById('teach-title').value = '';
    document.getElementById('teach-location').value = '';
    document.getElementById('teach-note').value = '';
}

function closeTeachPreviewModal() {
    const modal = document.getElementById('teach-preview-modal');
    if (modal) modal.classList.add('hidden');
}

function syncStartWeekDropdownOptions(roleVal) {
    const startWeekSel = document.getElementById('teach-start-week');
    if (!startWeekSel) return;
    const maxW = roleVal === 'TA' ? 13 : 15;
    const prevVal = Math.min(maxW, Math.max(1, Number(startWeekSel.value) || 1));

    let html = '';
    for (let w = 1; w <= maxW; w++) {
        const label = w === 1 ? 'Tuần 1 (Từ đầu khóa)' : w === 2 ? 'Tuần 2 (Ví dụ: PTI16)' : `Tuần ${w}`;
        html += `<option value="${w}" ${w === prevVal ? 'selected' : ''}>${label}</option>`;
    }
    startWeekSel.innerHTML = html;
}

// Bật tắt trường ca Trial linh hoạt
function setupTeachingFormDynamicFields() {
    const jobTypeSelect = document.getElementById('teach-job-type');
    const roleSelect = document.getElementById('teach-role');
    const roleWrapper = document.getElementById('wrapper-teach-role');
    const trialTypeWrapper = document.getElementById('wrapper-teach-trial-type');
    const dayOfWeekWrapper = document.getElementById('wrapper-teach-day-of-week');
    const startWeekWrapper = document.getElementById('wrapper-teach-start-week');
    const studentCountInput = document.getElementById('teach-student-count');

    function updateFields() {
        const val = jobTypeSelect.value;
        if (val === 'trial') {
            if (roleWrapper) roleWrapper.classList.add('hidden');
            if (trialTypeWrapper) trialTypeWrapper.classList.remove('hidden');
        } else {
            if (roleWrapper) roleWrapper.classList.remove('hidden');
            if (trialTypeWrapper) trialTypeWrapper.classList.add('hidden');
        }

        if (val === 'single') {
            if (dayOfWeekWrapper) dayOfWeekWrapper.classList.add('hidden');
            if (startWeekWrapper) startWeekWrapper.classList.add('hidden');
        } else {
            if (dayOfWeekWrapper) dayOfWeekWrapper.classList.remove('hidden');
            if (startWeekWrapper) startWeekWrapper.classList.remove('hidden');
        }
        if (roleSelect) syncStartWeekDropdownOptions(roleSelect.value);
        if (studentCountInput) updateStudentCountBadge(Number(studentCountInput.value));
        updateLiveSalaryEstimate();
    }

    if (roleSelect) {
        roleSelect.addEventListener('change', () => {
            syncStartWeekDropdownOptions(roleSelect.value);
            updateLiveSalaryEstimate();
        });
    }

    if (jobTypeSelect) {
        jobTypeSelect.addEventListener('change', updateFields);
    }
    if (studentCountInput) {
        studentCountInput.addEventListener('input', () => {
            updateStudentCountBadge(Number(studentCountInput.value));
            updateLiveSalaryEstimate();
        });
    }

    ['teach-start-time', 'teach-end-time', 'teach-role', 'teach-trial-type', 'teach-start-week'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', updateLiveSalaryEstimate);
    });

    updateFields();
}

// =========================================================================
// 11. EXPORT & IMPORT (JSON, iCAL .ICS)
// =========================================================================

function exportDataJSON() {
    const data = {
        courses: state.courses,
        sessions: state.sessions,
        personalEvents: state.personalEvents,
        salarySettings: state.salarySettings,
        exportedAt: new Date().toISOString(),
        version: '2.1'
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lich_ca_nhan_backup_${formatDateISO(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất file sao lưu JSON thành công!', 'success');
}

function importDataJSON(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = JSON.parse(e.target.result);
            if (data.courses && data.sessions) {
                state.courses = data.courses;
                state.sessions = data.sessions;
                state.personalEvents = data.personalEvents || [];
                if (data.salarySettings) state.salarySettings = data.salarySettings;
                saveStorage();
                renderCurrentView();
                showToast('Đã phục hồi dữ liệu từ file JSON thành công!', 'success');
            } else {
                alert('File JSON không hợp lệ!');
            }
        } catch (err) {
            alert('Lỗi khi đọc file: ' + err.message);
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}

function exportToICal() {
    let icsContent = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Lich Am & Day Hoc//Antigravity SPA//VI',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:Lịch Cá Nhân & Dạy Học'
    ];

    const curYear = state.currentDate.getFullYear();
    for (let m = 1; m <= 12; m++) {
        const events = getEventsForMonth(curYear, m);
        events.forEach(ev => {
            const startParts = ev.startTime.split(':');
            const endParts = ev.endTime.split(':');
            const dateParts = ev.date.split('-');

            const dtStart = `${dateParts[0]}${dateParts[1]}${dateParts[2]}T${startParts[0]}${startParts[1]}00`;
            const dtEnd = `${dateParts[0]}${dateParts[1]}${dateParts[2]}T${endParts[0]}${endParts[1]}00`;

            icsContent.push('BEGIN:VEVENT');
            icsContent.push(`UID:${ev.id || 'evt-' + Math.random()}@lichamdayhoc.local`);
            icsContent.push(`DTSTAMP:${dateParts[0]}${dateParts[1]}${dateParts[2]}T000000Z`);
            icsContent.push(`DTSTART:${dtStart}`);
            icsContent.push(`DTEND:${dtEnd}`);
            icsContent.push(`SUMMARY:${ev.title}`);
            const loc = ev.branch ? `${ev.branch} - ${ev.location || ''}` : ev.location || '';
            if (loc) icsContent.push(`LOCATION:${loc}`);
            let desc = ev.description || ev.statusMessage || '';
            if (ev.salaryInfo) desc += ` [Lương: ${formatCurrency(ev.salaryInfo.salary)}]`;
            icsContent.push(`DESCRIPTION:${desc}`);
            icsContent.push('END:VEVENT');
        });
    }

    icsContent.push('END:VCALENDAR');

    const blob = new Blob([icsContent.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lich_am_dayhoc_${curYear}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất file .ics! Bạn có thể mở để thêm vào Google/Apple Calendar.', 'success');
}

// =========================================================================
// 12. TOAST NOTIFICATIONS & PWA INSTALL
// =========================================================================

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    if (!toast) return;

    let bgClass = 'bg-slate-900 text-white shadow-xl';
    if (type === 'success') bgClass = 'bg-emerald-800 text-white shadow-xl shadow-emerald-950/20';
    if (type === 'error') bgClass = 'bg-red-800 text-white shadow-xl shadow-red-950/20';

    toast.className = `fixed bottom-6 right-6 px-5 py-3 rounded-2xl text-xs font-bold transition-all duration-300 z-50 flex items-center gap-2 transform translate-y-0 opacity-100 ${bgClass}`;
    toast.innerHTML = `<span>${type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'}</span><span>${message}</span>`;

    setTimeout(() => {
        toast.className = 'fixed bottom-6 right-6 px-5 py-3 rounded-2xl text-xs font-bold transition-all duration-300 z-50 transform translate-y-10 opacity-0 pointer-events-none';
    }, 3500);
}

function setupPWA() {
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js')
                .then(reg => console.log('Service Worker đăng ký thành công:', reg.scope))
                .catch(err => console.warn('Service Worker đăng ký thất bại:', err));
        });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        state.deferredPrompt = e;
        const installBtn = document.getElementById('btn-pwa-install');
        if (installBtn) {
            installBtn.classList.remove('hidden');
        }
    });

    const installBtn = document.getElementById('btn-pwa-install');
    if (installBtn) {
        installBtn.addEventListener('click', async () => {
            if (state.deferredPrompt) {
                state.deferredPrompt.prompt();
                const choiceResult = await state.deferredPrompt.userChoice;
                if (choiceResult.outcome === 'accepted') {
                    showToast('Cảm ơn bạn đã cài đặt ứng dụng!', 'success');
                }
                state.deferredPrompt = null;
                installBtn.classList.add('hidden');
            }
        });
    }
}

// =========================================================================
// 13. INITIALIZATION & DOM BINDINGS
// =========================================================================

document.addEventListener('DOMContentLoaded', () => {
    initStorage();
    setupPWA();
    setupPersonalEventValidation();
    setupTeachingFormDynamicFields();
    initMaterialsDragDrop();

    const teachStartDateInput = document.getElementById('teach-start-date');
    const teachDaySelect = document.getElementById('teach-day-of-week');
    if (teachStartDateInput && teachDaySelect) {
        teachStartDateInput.addEventListener('change', (e) => {
            if (e.target.value) {
                const d = parseDateISO(e.target.value);
                teachDaySelect.value = d.getDay();
            }
        });
    }

    document.getElementById('btn-prev-month').addEventListener('click', () => {
        state.currentDate.setMonth(state.currentDate.getMonth() - 1);
        renderCurrentView();
    });

    document.getElementById('btn-next-month').addEventListener('click', () => {
        state.currentDate.setMonth(state.currentDate.getMonth() + 1);
        renderCurrentView();
    });

    document.getElementById('btn-today').addEventListener('click', () => {
        state.currentDate = new Date();
        renderCurrentView();
    });

    const btnFilter = document.getElementById('btn-filter-dropdown');
    const menuFilter = document.getElementById('filter-dropdown-menu');
    if (btnFilter) {
        btnFilter.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleFilterDropdown();
        });
    }
    if (menuFilter) {
        menuFilter.addEventListener('click', (e) => {
            e.stopPropagation();
        });
    }

    ['phongSanh', 'samHoi', 'teaching', 'personal'].forEach(filterKey => {
        const chk = document.getElementById(`filter-${filterKey}`);
        if (chk) {
            chk.checked = state.filters[filterKey];
            chk.addEventListener('change', (e) => {
                state.filters[filterKey] = e.target.checked;
                saveStorage();
                updateFilterBadgeCount();
                renderCurrentView();
            });
        }
    });

    updateFilterBadgeCount();

    const teachForm = document.getElementById('form-create-teaching');
    if (teachForm) teachForm.addEventListener('submit', handleGenerateTeachingSchedule);

    const personalForm = document.getElementById('form-add-personal');
    if (personalForm) personalForm.addEventListener('submit', handleAddPersonalEvent);

    const trialForm = document.getElementById('form-add-trial');
    if (trialForm) trialForm.addEventListener('submit', handleAddTrialSession);
    setupTrialModalValidation();

    const todayISO = formatDateISO(new Date());
    if (teachStartDateInput) teachStartDateInput.value = todayISO;
    const personalDateInput = document.getElementById('personal-event-date');
    if (personalDateInput) personalDateInput.value = todayISO;
    if (teachDaySelect) teachDaySelect.value = new Date().getDay();

    // Khởi tạo live estimate, presets & Apple iOS Alarm 24h scroll wheels
    renderTimePresetsGrid();
    initAppleTimeWheels();
    syncTeachTimeSliderUI('18:00', '20:30', false);
    updateTelegramHeaderIndicator();
    checkAutoDailyTelegram();
    if (state.telegramSettings.autoSyncCommands !== false) {
        syncTelegramCommands(false);
    }
    syncFromRepoScheduleJson();
    setInterval(syncFromRepoScheduleJson, 120000); // Tự động đồng bộ mỗi 2 phút khi đang mở web trên máy tính

    setViewMode('month');
});

async function syncFromRepoScheduleJson() {
    try {
        const resp = await fetch(`./data/schedule.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!resp.ok) return;
        const data = await resp.json();
        if (!data || typeof data !== 'object') return;

        let changed = false;
        const existingCourseIds = new Set(state.courses.map(c => c.id));
        const existingSessionIds = new Set(state.sessions.map(s => s.id));
        const existingPersonalIds = new Set(state.personalEvents.map(p => p.id));

        if (Array.isArray(data.courses)) {
            data.courses.forEach(c => {
                if (c && c.id && !existingCourseIds.has(c.id)) {
                    state.courses.push(c);
                    existingCourseIds.add(c.id);
                    changed = true;
                }
            });
        }
        if (Array.isArray(data.sessions)) {
            data.sessions.forEach(s => {
                if (s && s.id && !existingSessionIds.has(s.id)) {
                    state.sessions.push(s);
                    existingSessionIds.add(s.id);
                    changed = true;
                }
            });
        }
        if (Array.isArray(data.personalEvents)) {
            data.personalEvents.forEach(p => {
                if (p && p.id && !existingPersonalIds.has(p.id)) {
                    state.personalEvents.push(p);
                    existingPersonalIds.add(p.id);
                    changed = true;
                }
            });
        }

        if (changed) {
            saveStorage();
            renderCurrentView();
        }
    } catch (e) {
        // Bỏ qua nếu chạy file:// trực tiếp hoặc offline
    }
}

// =========================================================================
// FILTER DROPDOWN CONTROLS (GLOBAL SCOPE)
// =========================================================================

function toggleFilterDropdown(forceState = null) {
    const menu = document.getElementById('filter-dropdown-menu');
    const chevron = document.getElementById('filter-chevron');
    if (!menu) return;
    const isHidden = menu.classList.contains('hidden');
    const shouldOpen = forceState !== null ? forceState : isHidden;
    if (shouldOpen) {
        menu.classList.remove('hidden');
        if (chevron) chevron.classList.add('rotate-180');
    } else {
        menu.classList.add('hidden');
        if (chevron) chevron.classList.remove('rotate-180');
    }
}

function updateFilterBadgeCount() {
    const badge = document.getElementById('filter-badge-count');
    if (!badge) return;
    const activeCount = Object.values(state.filters).filter(Boolean).length;
    badge.textContent = activeCount;
    if (activeCount === 4) {
        badge.className = 'w-5 h-5 rounded-full bg-emerald-700 text-white text-[10px] font-bold flex items-center justify-center';
    } else if (activeCount > 0) {
        badge.className = 'w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center';
    } else {
        badge.className = 'w-5 h-5 rounded-full bg-slate-400 text-white text-[10px] font-bold flex items-center justify-center';
    }
}

function selectAllFilters(checked = true) {
    ['phongSanh', 'samHoi', 'teaching', 'personal'].forEach(key => {
        state.filters[key] = checked;
        const chk = document.getElementById(`filter-${key}`);
        if (chk) chk.checked = checked;
    });
    saveStorage();
    updateFilterBadgeCount();
    renderCurrentView();
    if (mode === 'teach') {
        const sVal = document.getElementById('teach-start-time')?.value || '18:00';
        const eVal = document.getElementById('teach-end-time')?.value || '20:30';
        setTimeout(() => syncTeachTimeSliderUI(sVal, eVal, true), 20);
    }
}

// Tự động đóng menu bộ lọc khi nhấp ra ngoài
document.addEventListener('click', (e) => {
    const menu = document.getElementById('filter-dropdown-menu');
    const btn = document.getElementById('btn-filter-dropdown');
    const chevron = document.getElementById('filter-chevron');
    if (menu && !menu.classList.contains('hidden')) {
        if (!menu.contains(e.target) && (!btn || !btn.contains(e.target))) {
            menu.classList.add('hidden');
            if (chevron) chevron.classList.remove('rotate-180');
        }
    }
});

// Gán toàn cục window để gọi được từ inline HTML onclick
window.toggleFilterDropdown = toggleFilterDropdown;
window.updateFilterBadgeCount = updateFilterBadgeCount;
window.selectAllFilters = selectAllFilters;

// =========================================================================
// 14. TELEGRAM BOT NOTIFICATION & GITHUB ACTIONS SYNC
// =========================================================================

function escapeTelegramHTML(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function updateTelegramHeaderIndicator() {
    const dot = document.getElementById('tg-status-dot');
    if (!dot) return;
    const isConfigured = Boolean(state.telegramSettings.botToken && state.telegramSettings.chatId);
    dot.className = isConfigured
        ? 'w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]'
        : 'w-2 h-2 rounded-full bg-slate-300';
}

function setTelegramFeedback(message, isSuccess = true) {
    const box = document.getElementById('tg-feedback-box');
    if (!box) return;
    box.className = isSuccess
        ? 'p-3 rounded-xl text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200'
        : 'p-3 rounded-xl text-xs font-medium bg-red-50 text-red-700 border border-red-200';
    box.innerHTML = message;
    box.classList.remove('hidden');
}

function openTelegramModal() {
    const modal = document.getElementById('telegram-modal');
    if (!modal) return;
    const tokenInput = document.getElementById('tg-bot-token');
    const chatIdInput = document.getElementById('tg-chat-id');
    const autoCreateChk = document.getElementById('tg-auto-on-create');
    const autoDailyChk = document.getElementById('tg-auto-daily-open');
    const autoSyncChk = document.getElementById('tg-auto-sync-commands');
    const feedbackBox = document.getElementById('tg-feedback-box');

    if (tokenInput) tokenInput.value = state.telegramSettings.botToken || '';
    if (chatIdInput) chatIdInput.value = state.telegramSettings.chatId || '';
    if (autoCreateChk) autoCreateChk.checked = state.telegramSettings.autoOnCreate !== false;
    if (autoDailyChk) autoDailyChk.checked = Boolean(state.telegramSettings.autoDailyOnOpen);
    if (autoSyncChk) autoSyncChk.checked = state.telegramSettings.autoSyncCommands !== false;
    if (feedbackBox) feedbackBox.classList.add('hidden');

    modal.classList.remove('hidden');
}

function closeTelegramModal() {
    const modal = document.getElementById('telegram-modal');
    if (modal) modal.classList.add('hidden');
}

function toggleTelegramTokenVisibility() {
    const input = document.getElementById('tg-bot-token');
    if (!input) return;
    input.type = input.type === 'password' ? 'text' : 'password';
}

function readTelegramInputsIntoState() {
    const tokenInput = document.getElementById('tg-bot-token');
    const chatIdInput = document.getElementById('tg-chat-id');
    const autoCreateChk = document.getElementById('tg-auto-on-create');
    const autoDailyChk = document.getElementById('tg-auto-daily-open');
    const autoSyncChk = document.getElementById('tg-auto-sync-commands');

    if (tokenInput) state.telegramSettings.botToken = tokenInput.value.trim();
    if (chatIdInput) state.telegramSettings.chatId = chatIdInput.value.trim();
    if (autoCreateChk) state.telegramSettings.autoOnCreate = autoCreateChk.checked;
    if (autoDailyChk) state.telegramSettings.autoDailyOnOpen = autoDailyChk.checked;
    if (autoSyncChk) state.telegramSettings.autoSyncCommands = autoSyncChk.checked;
}

function saveTelegramSettings() {
    readTelegramInputsIntoState();
    saveStorage();
    updateTelegramHeaderIndicator();
    setTelegramFeedback('✅ Đã lưu cấu hình Telegram vào trình duyệt!', true);
    showToast('Đã lưu cấu hình Telegram!', 'success');
}

async function sendTelegramMessage(htmlText, customToken = null, customChatId = null) {
    const botToken = (customToken !== null ? customToken : state.telegramSettings.botToken || '').trim();
    const chatId = (customChatId !== null ? customChatId : state.telegramSettings.chatId || '').trim();

    if (!botToken || !chatId) {
        return { ok: false, error: 'Chưa nhập Bot Token hoặc Chat ID.' };
    }

    try {
        const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: chatId,
                text: htmlText,
                parse_mode: 'HTML',
                disable_web_page_preview: true
            })
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
            return { ok: false, error: data.description || `HTTP ${resp.status}` };
        }
        return { ok: true, data };
    } catch (err) {
        return { ok: false, error: err.message || 'Lỗi kết nối mạng' };
    }
}

function formatTeachingSessionTelegramLine(ev) {
    const timeRange = `${ev.startTime} - ${ev.endTime}`;
    const courseName = ev.courseTitle || ev.title || 'Lớp dạy';
    const maxW = ev.totalWeeks || (ev.role === 'TA' ? 13 : 15);
    const sessionNum = ev.weekNumber ? `Buổi ${ev.weekNumber}/${maxW}` : '';
    const jobLabel = ev.jobType === 'trial' ? '🎯 Trial' : ev.jobType === 'makeup' ? '🔄 Dạy bù' : (ev.role === 'TA' ? '🧑‍🏫 TA' : '👨‍🏫 LEC');
    const branchText = ev.branch ? escapeTelegramHTML(ev.branch) : 'MindX';
    const roomText = (ev.location && ev.location !== ev.branch) ? ` (${escapeTelegramHTML(ev.location)})` : '';
    const studentText = ev.studentCount ? `${ev.studentCount} HS` : '';
    const salaryText = ev.salaryInfo ? formatCurrency(ev.salaryInfo.salary) : '';

    let line = `📚 <b>[${timeRange}] ${escapeTelegramHTML(courseName)}</b>`;
    if (sessionNum) line += ` — <b>${sessionNum}</b>`;
    line += `\n   • ${jobLabel}${studentText ? ` (${studentText})` : ''} | 🏢 ${branchText}${roomText}`;
    if (salaryText) line += `\n   • 💰 Lương buổi này: <b>${salaryText}</b>`;
    if (ev.note) line += `\n   • 📝 Ghi chú: <i>${escapeTelegramHTML(ev.note)}</i>`;
    if (ev.status === 'danger') {
        line += `\n   • ⚠️ <i>Cảnh báo: ${escapeTelegramHTML(ev.statusMessage)}</i>`;
    }
    return line + '\n';
}

function buildDayScheduleTelegramText(dateStr, headingPrefix = '📅 LỊCH TRÌNH NGÀY', emptyText = '✨ Ngày này chưa có sự kiện hay buổi dạy nào.') {
    const dObj = parseDateISO(dateStr);
    const dayName = getDayOfWeekName(dObj);
    let lunarStr = '';
    if (window.AmLich && window.AmLich.convertSolar2Lunar) {
        const lunar = window.AmLich.convertSolar2Lunar(dObj.getDate(), dObj.getMonth() + 1, dObj.getFullYear(), 7.0);
        lunarStr = `${lunar[0]}/${lunar[1]}${lunar[3] === 1 ? ' (Nhuận)' : ''} ÂL`;
    }

    const events = getAllRawEventsForDate(dateStr);
    let msg = `<b>${headingPrefix} ${dayName}, ${formatDateVN(dateStr)}</b>\n`;
    if (lunarStr) {
        msg += `🌙 Âm lịch: <i>${lunarStr}</i>\n`;
    }
    msg += `────────────────────\n`;

    if (events.length === 0) {
        msg += `${emptyText}\n`;
        return msg;
    }

    events.forEach(ev => {
        const timeRange = `${ev.startTime} - ${ev.endTime}`;
        if (ev.type === 'phong_sanh') {
            msg += `🕊️ <b>[${timeRange}] ${escapeTelegramHTML(ev.title)}</b>\n`;
        } else if (ev.type === 'sam_hoi') {
            msg += `📿 <b>[${timeRange}] ${escapeTelegramHTML(ev.title)}</b>\n`;
        } else if (ev.category === 'teaching') {
            msg += formatTeachingSessionTelegramLine(ev);
        } else {
            const loc = ev.location ? ` (${escapeTelegramHTML(ev.location)})` : '';
            msg += `📌 <b>[${timeRange}] ${escapeTelegramHTML(ev.title)}</b>${loc}\n`;
        }
    });

    return msg;
}

function buildUpcomingDaysTelegramText(days = 7) {
    const today = new Date();
    let msg = `<b>📆 TỔNG HỢP LỊCH ${days} NGÀY TỚI</b>\n`;
    msg += `────────────────────\n`;

    let hasAny = false;
    for (let i = 0; i < days; i++) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
        const dateStr = formatDateISO(d);
        const events = getAllRawEventsForDate(dateStr);
        if (events.length === 0) continue;

        hasAny = true;
        let lunarTag = '';
        if (window.AmLich && window.AmLich.convertSolar2Lunar) {
            const lunar = window.AmLich.convertSolar2Lunar(d.getDate(), d.getMonth() + 1, d.getFullYear(), 7.0);
            lunarTag = ` (${lunar[0]}/${lunar[1]} ÂL)`;
        }
        msg += `\n<b>▸ ${getDayOfWeekName(d)} ${formatDateVN(dateStr)}${lunarTag}:</b>\n`;
        events.forEach(ev => {
            if (ev.category === 'teaching') {
                const courseName = ev.courseTitle || ev.title;
                const maxW = ev.totalWeeks || (ev.role === 'TA' ? 13 : 15);
                const sessionTag = ev.weekNumber ? ` (Buổi ${ev.weekNumber}/${maxW})` : '';
                const branch = ev.branch ? ` • 🏢 ${escapeTelegramHTML(ev.branch)}` : '';
                msg += `  📚 ${ev.startTime}-${ev.endTime}: <b>${escapeTelegramHTML(courseName)}</b>${sessionTag}${branch}\n`;
            } else {
                const icon = ev.type === 'phong_sanh' ? '🕊️' : ev.type === 'sam_hoi' ? '📿' : '📌';
                msg += `  ${icon} ${ev.startTime}-${ev.endTime}: ${escapeTelegramHTML(ev.title)}\n`;
            }
        });
    }

    if (!hasAny) {
        msg += `\n✨ Không có sự kiện nào trong ${days} ngày tới.`;
    }
    return msg;
}

async function testTelegramConnection() {
    readTelegramInputsIntoState();
    saveStorage();
    updateTelegramHeaderIndicator();

    const text = `✅ <b>Kết nối Telegram thành công!</b>\nLịch Cá Nhân (Âm Lịch & MindX) đã sẵn sàng gửi thông báo cho bạn.`;
    setTelegramFeedback('⏳ Đang gửi tin nhắn thử tới Telegram...', true);
    const res = await sendTelegramMessage(text);
    if (res.ok) {
        setTelegramFeedback('✅ Đã gửi tin nhắn thử thành công! Hãy kiểm tra Telegram của bạn.', true);
        showToast('Đã gửi tin nhắn thử lên Telegram!', 'success');
    } else {
        setTelegramFeedback(`❌ Gửi thất bại: <b>${escapeTelegramHTML(res.error)}</b>`, false);
        showToast('Gửi Telegram thất bại!', 'error');
    }
}

async function sendTodayToTelegram() {
    readTelegramInputsIntoState();
    saveStorage();
    updateTelegramHeaderIndicator();

    const todayStr = formatDateISO(new Date());
    const text = buildDayScheduleTelegramText(todayStr, '📅 LỊCH HÔM NAY:');
    setTelegramFeedback('⏳ Đang gửi lịch hôm nay tới Telegram...', true);
    const res = await sendTelegramMessage(text);
    if (res.ok) {
        setTelegramFeedback('✅ Đã gửi Lịch Hôm Nay lên Telegram!', true);
        showToast('Đã gửi lịch hôm nay lên Telegram!', 'success');
    } else {
        setTelegramFeedback(`❌ Gửi thất bại: <b>${escapeTelegramHTML(res.error)}</b>`, false);
    }
}

async function sendTomorrowToTelegram() {
    readTelegramInputsIntoState();
    saveStorage();
    updateTelegramHeaderIndicator();

    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrowStr = formatDateISO(tomorrow);
    const text = buildDayScheduleTelegramText(tomorrowStr, '🌙 NHẮC LỊCH NGÀY MAI:', '✨ Ngày mai chưa có buổi dạy hay sự kiện nào.');
    setTelegramFeedback('⏳ Đang gửi nhắc lịch ngày mai tới Telegram...', true);
    const res = await sendTelegramMessage(text);
    if (res.ok) {
        setTelegramFeedback('✅ Đã gửi Nhắc Lịch Ngày Mai lên Telegram!', true);
        showToast('Đã gửi nhắc lịch ngày mai lên Telegram!', 'success');
    } else {
        setTelegramFeedback(`❌ Gửi thất bại: <b>${escapeTelegramHTML(res.error)}</b>`, false);
    }
}

async function sendUpcomingToTelegram() {
    readTelegramInputsIntoState();
    saveStorage();
    updateTelegramHeaderIndicator();

    const text = buildUpcomingDaysTelegramText(7);
    setTelegramFeedback('⏳ Đang gửi lịch 7 ngày tới lên Telegram...', true);
    const res = await sendTelegramMessage(text);
    if (res.ok) {
        setTelegramFeedback('✅ Đã gửi lịch 7 ngày tới lên Telegram!', true);
        showToast('Đã gửi lịch 7 ngày tới lên Telegram!', 'success');
    } else {
        setTelegramFeedback(`❌ Gửi thất bại: <b>${escapeTelegramHTML(res.error)}</b>`, false);
    }
}

function buildMonthlySalaryTelegramText(year, month) {
    const summary = getMonthlySalarySummary(year, month);
    const payout = getPayoutDateInfo(year, month);
    const todayStr = formatDateISO(new Date());

    // Tính lương đã dạy tính đến hôm nay (month-to-date)
    let earnedToDate = 0;
    let sessionsToDate = 0;
    let hoursToDate = 0;
    summary.sessions.forEach(s => {
        if (s.date <= todayStr) {
            earnedToDate += s.salaryCalculation.salary;
            sessionsToDate++;
            hoursToDate += s.salaryCalculation.durationHours;
        }
    });

    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;
    const prevSummary = getMonthlySalarySummary(prevYear, prevMonth);
    const prevPayout = getPayoutDateInfo(prevYear, prevMonth);

    let msg = `<b>💰 BÁO CÁO LƯƠNG THÁNG ${month}/${year} (Rank ${state.salarySettings.rank})</b>\n`;
    msg += `────────────────────\n`;
    msg += `✅ <b>Đã dạy đến hôm nay:</b> <b>${formatCurrency(earnedToDate)}</b> (${sessionsToDate} buổi • ${hoursToDate.toFixed(1)}h)\n`;
    msg += `📊 <b>Dự toán cả tháng ${month}/${year}:</b> <b>${formatCurrency(summary.totalSalary)}</b> (${summary.totalSessions} buổi • ${summary.totalHours.toFixed(1)}h)\n`;
    msg += `📅 <b>Ngày nhận lương kỳ này:</b> ${payout.text}\n`;
    msg += `\n<b>📋 Cơ cấu buổi tháng ${month}/${year}:</b>\n`;
    msg += `• 👨‍🏫 Giảng viên LEC: ${summary.lecCount} buổi\n`;
    msg += `• 🧑‍🏫 Trợ giảng TA: ${summary.taCount} buổi\n`;
    msg += `• 🎯 Ca Trial: ${summary.trialCount} buổi\n`;
    msg += `• 🔄 Dạy bù: ${summary.makeupCount} buổi\n`;

    if (prevSummary.totalSessions > 0) {
        msg += `\n💵 <b>Kỳ lương tháng ${prevMonth}/${prevYear} (nhận ${prevPayout.text}):</b> <b>${formatCurrency(prevSummary.totalSalary)}</b> (${prevSummary.totalSessions} buổi)\n`;
    }

    return msg;
}

async function sendMonthlySalaryToTelegram() {
    readTelegramInputsIntoState();
    saveStorage();
    updateTelegramHeaderIndicator();

    const curYear = state.currentDate.getFullYear();
    const curMonth = state.currentDate.getMonth() + 1;
    const text = buildMonthlySalaryTelegramText(curYear, curMonth);
    setTelegramFeedback(`⏳ Đang gửi báo cáo lương tháng ${curMonth}/${curYear} tới Telegram...`, true);
    const res = await sendTelegramMessage(text);
    if (res.ok) {
        setTelegramFeedback(`✅ Đã gửi báo cáo lương tháng ${curMonth}/${curYear} lên Telegram!`, true);
        showToast(`Đã gửi báo cáo lương tháng ${curMonth}/${curYear}!`, 'success');
    } else {
        setTelegramFeedback(`❌ Gửi thất bại: <b>${escapeTelegramHTML(res.error)}</b>`, false);
    }
}

async function notifyTelegramOnNewCourse(courseData) {
    if (!state.telegramSettings.autoOnCreate) return;
    if (!state.telegramSettings.botToken || !state.telegramSettings.chatId) return;

    const totalSalary = courseData.sessions.reduce((sum, s) => sum + (s.salaryInfo ? s.salaryInfo.salary : 0), 0);
    const dangerCount = courseData.sessions.filter(s => s.status === 'danger').length;

    if (courseData.isSingleOnly) {
        const s = courseData.sessions[0];
        let msg = `🔄 <b>ĐÃ THÊM BUỔI DẠY THAY (1 BUỔI ĐƠN)</b>\n`;
        msg += `• Lớp: <b>${escapeTelegramHTML(s.courseTitle || s.title)}</b>\n`;
        msg += `• Ngày: ${DAY_NAMES[parseDateISO(s.date).getDay()]}, ${formatDateVN(s.date)} (${s.startTime} - ${s.endTime})\n`;
        msg += `• Chi nhánh: 🏢 ${escapeTelegramHTML(s.branch)}\n`;
        msg += `• Vai trò: ${s.role === 'TA' ? 'Trợ giảng TA' : 'Giảng viên LEC'} (${s.studentCount} HS)\n`;
        msg += `• Cộng vào lương tháng: 💰 <b>${formatCurrency(totalSalary)}</b>`;
        if (dangerCount > 0) msg += `\n⚠️ <b>Lưu ý:</b> Buổi này có xung đột lịch 30 phút!`;
        await sendTelegramMessage(msg);
        return;
    }

    const c = courseData.course;
    let msg = `📚 <b>ĐÃ THÊM LỚP HỌC MỚI (${courseData.sessions.length} BUỔI)</b>\n`;
    msg += `• Lớp: <b>${escapeTelegramHTML(c.title)}</b>\n`;
    msg += `• Chi nhánh: 🏢 ${escapeTelegramHTML(c.branch)}\n`;
    msg += `• Lịch: ${DAY_NAMES[c.dayOfWeek]} hàng tuần (${c.startTime} - ${c.endTime})\n`;
    msg += `• Bắt đầu: ${formatDateVN(c.startDate)} (Tuần ${c.startWeek || 1}→${c.weeksCount || 14}) • Sĩ số: ${c.studentCount} HS\n`;
    msg += `• Dự toán khóa: 💰 <b>${formatCurrency(totalSalary)}</b>\n`;
    if (dangerCount > 0) {
        msg += `⚠️ <b>Lưu ý:</b> Có ${dangerCount} buổi xung đột (quy tắc 30p hoặc giờ Sám hối)!`;
    }
    await sendTelegramMessage(msg);
}

async function notifyTelegramOnNewPersonalEvent(evt) {
    if (!state.telegramSettings.autoOnCreate) return;
    if (!state.telegramSettings.botToken || !state.telegramSettings.chatId) return;

    let msg = `📌 <b>SỰ KIỆN CÁ NHÂN MỚI</b>\n`;
    msg += `• Tên: <b>${escapeTelegramHTML(evt.title)}</b>\n`;
    msg += `• Thời gian: ${formatDateVN(evt.date)} (${evt.startTime} - ${evt.endTime})\n`;
    if (evt.location) msg += `• Địa điểm: ${escapeTelegramHTML(evt.location)}\n`;
    if (evt.note) msg += `• Ghi chú: ${escapeTelegramHTML(evt.note)}\n`;
    await sendTelegramMessage(msg);
}

async function checkAutoDailyTelegram() {
    if (!state.telegramSettings.autoDailyOnOpen) return;
    if (!state.telegramSettings.botToken || !state.telegramSettings.chatId) return;

    const todayStr = formatDateISO(new Date());
    if (state.telegramSettings.lastDailySentDate === todayStr) return;

    const events = getAllRawEventsForDate(todayStr);
    if (events.length === 0) return;

    const text = buildDayScheduleTelegramText(todayStr, '🌅 NHẮC LỊCH HÔM NAY:');
    const res = await sendTelegramMessage(text);
    if (res.ok) {
        state.telegramSettings.lastDailySentDate = todayStr;
        saveStorage();
    }
}

function exportScheduleForGitHubActions() {
    const payload = {
        exportedAt: new Date().toISOString(),
        salarySettings: state.salarySettings,
        courses: state.courses,
        sessions: state.sessions,
        personalEvents: state.personalEvents
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'schedule.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã tải schedule.json! Hãy đặt vào thư mục data/schedule.json trên GitHub.', 'success');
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

    // 1. Trích xuất ngày: dd/mm/yyyy hoặc dd/mm (dùng dấu /) hoặc "hôm nay" / "ngày mai"
    let dateStr = null;
    const fullDateMatch = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/);
    const shortDateMatch = text.match(/\b(\d{1,2})\/(\d{1,2})(?!\/\d)\b/);
    const now = new Date();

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
            dateStr = `${now.getFullYear()}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
    } else if (/ngày mai|mai\b/i.test(text)) {
        const tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        dateStr = formatDateISO(tmr);
    } else if (/hôm nay|hom nay/i.test(text)) {
        dateStr = formatDateISO(now);
    }

    // 2. Trích xuất khung giờ: HH:mm-HH:mm hoặc HHh-HHh hoặc HHh30-HHh30
    const timeRangeMatch = text.match(/(\d{1,2})[:hH](\d{2})?\s*[-–đến]+\s*(\d{1,2})(?:[:hH](\d{2})?)?/);
    if (!dateStr || !timeRangeMatch) {
        return null; // Chưa đủ ngày + khung giờ hợp lệ
    }

    const sH = String(Number(timeRangeMatch[1])).padStart(2, '0');
    const sM = timeRangeMatch[2] ? timeRangeMatch[2] : '00';
    const eH = String(Number(timeRangeMatch[3])).padStart(2, '0');
    const eM = timeRangeMatch[4] ? timeRangeMatch[4] : '00';
    const startTime = `${sH}:${sM}`;
    const endTime = `${eH}:${eM}`;
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) return null;

    // 3. Phân loại: Trial / Lớp 14 tuần / Sự kiện cá nhân
    const lower = text.toLowerCase();
    const isTrial = /\btrial\b|trải nghiệm|trai nghiem/i.test(lower);
    const isCourse = /^(lớp|lop|khóa|khoa)\b|\b(14\s*tuần|lec|ta)\b/i.test(lower) && !isTrial;

    const branch = resolveMindXBranch(text) || 'MindX Hải Thượng Lãn Ông (39HTLO)';
    const hsMatch = text.match(/(\d+)\s*(?:hs|học sinh|hoc sinh|hv|học viên|hoc vien)/i);
    const studentCount = hsMatch ? Math.max(1, Number(hsMatch[1])) : (isTrial ? 1 : 6);
    const role = /\bTA\b/i.test(text) ? 'TA' : 'LEC';

    // 4. Lấy tiêu đề sạch
    let title = '';
    if (text.includes('|')) {
        title = text.split('|')[0].trim();
    } else {
        title = text
            .replace(fullDateMatch ? fullDateMatch[0] : '', '')
            .replace(shortDateMatch ? shortDateMatch[0] : '', '')
            .replace(timeRangeMatch[0], '')
            .replace(/(\d+)\s*(?:hs|học sinh|hoc sinh|hv|học viên|hoc vien)/gi, '')
            .replace(/\b(39HTLO|490PTB|6183\/2|165-167NTT|165NTT|343PNL|LEC|TA|ngày mai|hôm nay)\b/gi, '')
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
            else trialType = 'online_per_student_40k';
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

async function syncTelegramCommands(isManual = false) {
    if (isManual) {
        readTelegramInputsIntoState();
        saveStorage();
        updateTelegramHeaderIndicator();
    }

    const botToken = (state.telegramSettings.botToken || '').trim();
    const expectedChatId = String(state.telegramSettings.chatId || '').trim();
    if (!botToken || !expectedChatId) {
        if (isManual) {
            setTelegramFeedback('❌ Vui lòng nhập Bot Token và Chat ID trước khi đồng bộ.', false);
        }
        return;
    }

    if (isManual) {
        setTelegramFeedback('⏳ Đang kiểm tra tin nhắn mới từ Telegram...', true);
    }

    try {
        const offset = (state.telegramSettings.lastUpdateId || 0) + 1;
        const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/getUpdates?offset=${offset}&limit=25`);
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
            if (isManual) setTelegramFeedback(`❌ Lỗi đọc Telegram: ${escapeTelegramHTML(data.description || resp.status)}`, false);
            return;
        }

        const updates = Array.isArray(data.result) ? data.result : [];
        let maxUpdateId = state.telegramSettings.lastUpdateId || 0;
        let createdCount = 0;
        const summaryLines = [];

        for (const upd of updates) {
            if (upd.update_id > maxUpdateId) maxUpdateId = upd.update_id;
            const msg = upd.message;
            if (!msg || !msg.text) continue;
            if (String(msg.chat.id) !== expectedChatId) continue; // Bảo mật: chỉ nhận lệnh từ chính Chat ID của bạn

            const parsed = parseTelegramCommandToEvent(msg.text);
            if (!parsed) continue;

            if (parsed.kind === 'trial') {
                const candidate = {
                    id: 'trial-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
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
                    note: 'Tạo nhanh từ Telegram',
                    status: 'safe',
                    createdAt: new Date().toISOString()
                };
                const conflicts = validateEventConflicts(candidate, getAllRawEventsForDate(parsed.date));
                if (conflicts.length > 0) {
                    await sendTelegramMessage(`⚠️ <b>Không thể tạo Trial "${escapeTelegramHTML(parsed.title)}"</b> (${formatDateVN(parsed.date)} ${parsed.startTime}-${parsed.endTime}) vì xung đột quy tắc 30 phút với: <i>${escapeTelegramHTML(conflicts[0].conflictingWith.title)}</i>`);
                    continue;
                }
                const salCal = calculateSessionSalary(candidate, state.salarySettings.hourlyRate);
                candidate.salaryInfo = salCal;
                state.sessions.push(candidate);
                createdCount++;
                summaryLines.push(`🎯 Trial: ${parsed.title} (${formatDateVN(parsed.date)}) +${formatCurrency(salCal.salary)}`);
                await sendTelegramMessage(`✅ <b>Đã tự động tạo Buổi Trial từ tin nhắn!</b>\n• Ca: <b>${escapeTelegramHTML(parsed.title)}</b>\n• Ngày: ${formatDateVN(parsed.date)} (${parsed.startTime} - ${parsed.endTime})\n• Chi nhánh: 🏢 ${escapeTelegramHTML(parsed.branch)}\n• Cộng vào lương: 💰 <b>${formatCurrency(salCal.salary)}</b>`);
            } else if (parsed.kind === 'course') {
                const dObj = parseDateISO(parsed.startDate);
                const result = previewTeachingSchedule({
                    title: parsed.title,
                    branch: parsed.branch,
                    studentCount: parsed.studentCount,
                    startDate: parsed.startDate,
                    dayOfWeek: dObj.getDay(),
                    startTime: parsed.startTime,
                    endTime: parsed.endTime,
                    location: parsed.branch,
                    note: 'Tạo nhanh từ Telegram',
                    role: parsed.role,
                    jobType: 'regular'
                });
                state.courses.push(result.course);
                state.sessions.push(...result.sessions);
                createdCount++;
                const totalSal = result.sessions.reduce((s, x) => s + (x.salaryInfo ? x.salaryInfo.salary : 0), 0);
                summaryLines.push(`📚 Lớp 14 tuần: ${parsed.title} (${formatDateVN(parsed.startDate)})`);
                await sendTelegramMessage(`✅ <b>Đã tự động tạo Lớp Mới (14 tuần) từ tin nhắn!</b>\n• Lớp: <b>${escapeTelegramHTML(parsed.title)}</b>\n• Khai giảng: ${formatDateVN(parsed.startDate)} (${parsed.startTime} - ${parsed.endTime})\n• Chi nhánh: 🏢 ${escapeTelegramHTML(parsed.branch)}\n• Dự toán 14 tuần: 💰 <b>${formatCurrency(totalSal)}</b>`);
            } else if (parsed.kind === 'personal') {
                const candidate = {
                    id: 'evt-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
                    title: parsed.title,
                    date: parsed.date,
                    startTime: parsed.startTime,
                    endTime: parsed.endTime,
                    location: '',
                    note: 'Tạo nhanh từ Telegram',
                    createdAt: new Date().toISOString()
                };
                const conflicts = validateEventConflicts(candidate, getAllRawEventsForDate(parsed.date));
                if (conflicts.length > 0) {
                    await sendTelegramMessage(`⚠️ <b>Không thể tạo sự kiện "${escapeTelegramHTML(parsed.title)}"</b> (${formatDateVN(parsed.date)} ${parsed.startTime}-${parsed.endTime}) vì xung đột quy tắc 30 phút với: <i>${escapeTelegramHTML(conflicts[0].conflictingWith.title)}</i>`);
                    continue;
                }
                state.personalEvents.push(candidate);
                createdCount++;
                summaryLines.push(`📌 Sự kiện: ${parsed.title} (${formatDateVN(parsed.date)})`);
                await sendTelegramMessage(`✅ <b>Đã tự động thêm Sự Kiện Cá Nhân!</b>\n• Tên: <b>${escapeTelegramHTML(parsed.title)}</b>\n• Thời gian: ${formatDateVN(parsed.date)} (${parsed.startTime} - ${parsed.endTime})`);
            }
        }

        if (maxUpdateId > (state.telegramSettings.lastUpdateId || 0)) {
            state.telegramSettings.lastUpdateId = maxUpdateId;
            saveStorage();
        }

        if (createdCount > 0) {
            saveStorage();
            renderCurrentView();
            showToast(`Đã tạo ${createdCount} lịch mới từ tin nhắn Telegram!`, 'success');
            if (isManual) {
                setTelegramFeedback(`✅ Đã tạo thành công <b>${createdCount}</b> lịch mới:<br>• ${summaryLines.join('<br>• ')}`, true);
            }
        } else if (isManual) {
            setTelegramFeedback('ℹ️ Không có tin nhắn tạo lịch mới nào từ Telegram (hoặc tin nhắn thiếu ngày/giờ).', true);
        }
    } catch (err) {
        if (isManual) {
            setTelegramFeedback(`❌ Lỗi kết nối Telegram: ${escapeTelegramHTML(err.message)}`, false);
        }
    }
}

function copyCalendarSubscribeLink() {
    const url = 'https://otispham.github.io/calender/data/calendar.ics';
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
            showToast('Đã copy link lịch .ics để dán vào Lịch máy tính!', 'success');
            setTelegramFeedback('✅ Đã copy link: <code>' + url + '</code> — hãy dán vào "Thêm lịch từ URL / Subscribe from web" trên Lịch máy tính hoặc Google Calendar!', true);
        }).catch(() => {
            prompt('Copy link lịch .ics bên dưới:', url);
        });
    } else {
        prompt('Copy link lịch .ics bên dưới:', url);
    }
}
window.copyCalendarSubscribeLink = copyCalendarSubscribeLink;

window.openTelegramModal = openTelegramModal;
window.closeTelegramModal = closeTelegramModal;
window.toggleTelegramTokenVisibility = toggleTelegramTokenVisibility;
window.saveTelegramSettings = saveTelegramSettings;
window.testTelegramConnection = testTelegramConnection;
window.sendTodayToTelegram = sendTodayToTelegram;
window.sendTomorrowToTelegram = sendTomorrowToTelegram;
window.sendUpcomingToTelegram = sendUpcomingToTelegram;
window.sendMonthlySalaryToTelegram = sendMonthlySalaryToTelegram;
window.exportScheduleForGitHubActions = exportScheduleForGitHubActions;
window.syncTelegramCommands = syncTelegramCommands;

// =========================================================================
// 15. QUICK SINGLE TRIAL SESSION MODAL (CỘNG TIỀN LƯƠNG THÁNG)
// =========================================================================

function openTrialModal(defaultDateStr = null) {
    const modal = document.getElementById('trial-session-modal');
    if (!modal) return;

    const dateInput = document.getElementById('trial-date');
    const alertBox = document.getElementById('trial-conflict-alert');
    if (dateInput) {
        dateInput.value = defaultDateStr || formatDateISO(new Date());
    }
    if (alertBox) alertBox.classList.add('hidden');

    updateTrialLivePreview();
    checkTrialLiveConflicts();
    modal.classList.remove('hidden');
}

function openTrialForSelectedDate() {
    const selectedDate = document.getElementById('personal-event-date')?.value || formatDateISO(new Date());
    closeDayDetailModal();
    openTrialModal(selectedDate);
}

function closeTrialModal() {
    const modal = document.getElementById('trial-session-modal');
    if (modal) modal.classList.add('hidden');
}

function applyTrialTimePreset(start, end) {
    const sInput = document.getElementById('trial-start-time');
    const eInput = document.getElementById('trial-end-time');
    if (sInput && eInput) {
        sInput.value = start;
        eInput.value = end;
        updateTrialLivePreview();
        checkTrialLiveConflicts();
    }
}

function changeTrialStudentCount(delta) {
    const input = document.getElementById('trial-students');
    if (!input) return;
    let val = Number(input.value) || 1;
    val = Math.max(1, Math.min(30, val + delta));
    input.value = val;
    updateTrialLivePreview();
}

function updateTrialLivePreview() {
    const mode = document.getElementById('trial-mode')?.value || 'offline_normal';
    const students = Number(document.getElementById('trial-students')?.value) || 1;
    const startTime = document.getElementById('trial-start-time')?.value || '08:30';
    const endTime = document.getElementById('trial-end-time')?.value || '11:30';

    const cal = calculateSessionSalary({
        jobType: 'trial',
        trialType: mode,
        trialStudents: students,
        studentCount: students,
        startTime,
        endTime
    }, state.salarySettings.hourlyRate);

    const descEl = document.getElementById('trial-live-salary-desc');
    const amountEl = document.getElementById('trial-live-salary-amount');
    if (descEl) descEl.textContent = cal.noteDesc;
    if (amountEl) amountEl.textContent = formatCurrency(cal.salary);
}

function checkTrialLiveConflicts() {
    const date = document.getElementById('trial-date')?.value;
    const start = document.getElementById('trial-start-time')?.value;
    const end = document.getElementById('trial-end-time')?.value;
    const alertBox = document.getElementById('trial-conflict-alert');
    const submitBtn = document.getElementById('btn-submit-trial');
    if (!alertBox || !submitBtn) return;

    if (!date || !start || !end) {
        alertBox.classList.add('hidden');
        submitBtn.disabled = false;
        return;
    }

    if (timeToMinutes(end) <= timeToMinutes(start)) {
        alertBox.innerHTML = `<div class="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-medium">⚠️ Giờ kết thúc phải sau giờ bắt đầu!</div>`;
        alertBox.classList.remove('hidden');
        submitBtn.disabled = true;
        return;
    }

    const candidate = { date, startTime: start, endTime: end, title: 'Ca Trial mới' };
    const existing = getAllRawEventsForDate(date);
    const conflicts = validateEventConflicts(candidate, existing);

    if (conflicts.length > 0) {
        let detailsHtml = conflicts.map(c => `<li><b>${c.conflictingWith.title}</b> (${c.conflictingWith.startTime} - ${c.conflictingWith.endTime}): ${c.description}</li>`).join('');
        alertBox.innerHTML = `
            <div class="p-3.5 bg-red-50 border border-red-300 text-red-800 rounded-xl text-xs space-y-1.5">
                <div class="font-bold flex items-center gap-1.5 text-red-700"><span>🚫</span><span>XUNG ĐỘT LỊCH (QUY TẮC 30 PHÚT)!</span></div>
                <ul class="list-disc list-inside space-y-0.5 text-red-700">${detailsHtml}</ul>
            </div>
        `;
        alertBox.classList.remove('hidden');
        submitBtn.disabled = true;
        submitBtn.classList.add('opacity-50', 'cursor-not-allowed');
    } else {
        alertBox.classList.add('hidden');
        submitBtn.disabled = false;
        submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
    }
}

function setupTrialModalValidation() {
    ['trial-date', 'trial-start-time', 'trial-end-time'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('change', () => {
                updateTrialLivePreview();
                checkTrialLiveConflicts();
            });
        }
    });
    const modeEl = document.getElementById('trial-mode');
    if (modeEl) modeEl.addEventListener('change', updateTrialLivePreview);
    const branchEl = document.getElementById('trial-branch');
    if (branchEl && modeEl) {
        branchEl.addEventListener('change', () => {
            if (branchEl.value === 'MindX Online' && modeEl.value === 'offline_normal') {
                modeEl.value = 'online_per_student_40k';
            } else if (branchEl.value !== 'MindX Online' && modeEl.value === 'online_per_student_40k') {
                modeEl.value = 'offline_normal';
            }
            updateTrialLivePreview();
        });
    }
    const stuEl = document.getElementById('trial-students');
    if (stuEl) stuEl.addEventListener('input', updateTrialLivePreview);
}

function handleAddTrialSession(e) {
    e.preventDefault();
    const title = document.getElementById('trial-title').value.trim() || 'Ca Trải Nghiệm (Trial)';
    const branch = document.getElementById('trial-branch').value;
    const date = document.getElementById('trial-date').value;
    const startTime = document.getElementById('trial-start-time').value;
    const endTime = document.getElementById('trial-end-time').value;
    const trialType = document.getElementById('trial-mode').value;
    const trialStudents = Number(document.getElementById('trial-students').value) || 1;
    const note = document.getElementById('trial-note').value.trim();

    if (!date || !startTime || !endTime) {
        alert('Vui lòng chọn ngày và giờ cho buổi Trial!');
        return;
    }

    const candidate = {
        id: 'trial-' + Date.now(),
        courseId: null,
        isSingleSession: true,
        courseTitle: title,
        title,
        branch,
        location: branch,
        date,
        startTime,
        endTime,
        role: 'LEC',
        jobType: 'trial',
        trialType,
        trialStudents,
        studentCount: trialStudents,
        note,
        status: 'safe',
        createdAt: new Date().toISOString()
    };

    const existing = getAllRawEventsForDate(date);
    const conflicts = validateEventConflicts(candidate, existing);
    if (conflicts.length > 0) {
        alert('Không thể lưu! Khung giờ bị xung đột với sự kiện khác theo quy tắc 30 phút.');
        return;
    }

    const salCal = calculateSessionSalary(candidate, state.salarySettings.hourlyRate);
    candidate.salaryInfo = salCal;

    state.sessions.push(candidate);
    saveStorage();
    closeTrialModal();
    renderCurrentView();

    showToast(`Đã thêm buổi Trial (${formatCurrency(salCal.salary)}) vào lương tháng!`, 'success');
    notifyTelegramOnNewTrial(candidate, salCal);
}

function deleteSingleSession(sessionId) {
    if (!confirm('Bạn có chắc muốn xóa buổi Trial lẻ này khỏi lịch và bảng lương?')) return;
    state.sessions = state.sessions.filter(s => s.id !== sessionId);
    saveStorage();
    renderCurrentView();
    showToast('Đã xóa buổi Trial lẻ!', 'info');
}

async function notifyTelegramOnNewTrial(sess, salCal) {
    if (!state.telegramSettings.autoOnCreate) return;
    if (!state.telegramSettings.botToken || !state.telegramSettings.chatId) return;

    let msg = `🎯 <b>ĐÃ THÊM BUỔI TRIAL MỚI</b>\n`;
    msg += `• Ca: <b>${escapeTelegramHTML(sess.title)}</b>\n`;
    msg += `• Ngày: ${DAY_NAMES[parseDateISO(sess.date).getDay()]}, ${formatDateVN(sess.date)} (${sess.startTime} - ${sess.endTime})\n`;
    msg += `• Chi nhánh: 🏢 ${escapeTelegramHTML(sess.branch)}\n`;
    msg += `• Hình thức: ${escapeTelegramHTML(salCal.noteDesc)}\n`;
    msg += `• Cộng vào lương tháng: 💰 <b>${formatCurrency(salCal.salary)}</b>`;
    await sendTelegramMessage(msg);
}

window.openTrialModal = openTrialModal;
window.openTrialForSelectedDate = openTrialForSelectedDate;
window.closeTrialModal = closeTrialModal;
window.applyTrialTimePreset = applyTrialTimePreset;
window.changeTrialStudentCount = changeTrialStudentCount;
window.deleteSingleSession = deleteSingleSession;

// =========================================================================
// 16. KHO TÀI LIỆU BÀI GIẢNG THEO TUẦN (INDEXEDDB + AUTO-UNZIP JSZIP)
// =========================================================================

const MATERIALS_DB_NAME = 'amlich_materials_db';
const MATERIALS_STORE = 'materials';
let activePreviewObjectUrl = null;

function openMaterialsDB() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
            reject(new Error('Trình duyệt không hỗ trợ IndexedDB'));
            return;
        }
        const req = indexedDB.open(MATERIALS_DB_NAME, 1);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(MATERIALS_STORE)) {
                db.createObjectStore(MATERIALS_STORE, { keyPath: 'id' });
            }
        };
        req.onsuccess = (e) => resolve(e.target.result);
        req.onerror = (e) => reject(e.target.error);
    });
}

async function getAllMaterialsFromDB() {
    try {
        const db = await openMaterialsDB();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(MATERIALS_STORE, 'readonly');
            const store = tx.objectStore(MATERIALS_STORE);
            const req = store.getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => reject(req.error);
        });
    } catch (e) {
        console.warn('IndexedDB read error:', e);
        return [];
    }
}

async function putMaterialToDB(item) {
    const db = await openMaterialsDB();
    return await new Promise((resolve, reject) => {
        const tx = db.transaction(MATERIALS_STORE, 'readwrite');
        const store = tx.objectStore(MATERIALS_STORE);
        const req = store.put(item);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });
}

async function deleteMaterialFromDB(id) {
    const db = await openMaterialsDB();
    return await new Promise((resolve, reject) => {
        const tx = db.transaction(MATERIALS_STORE, 'readwrite');
        const store = tx.objectStore(MATERIALS_STORE);
        const req = store.delete(id);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });
}

async function clearMaterialsDB() {
    const db = await openMaterialsDB();
    return await new Promise((resolve, reject) => {
        const tx = db.transaction(MATERIALS_STORE, 'readwrite');
        const store = tx.objectStore(MATERIALS_STORE);
        const req = store.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });
}

function guessMimeType(fileName) {
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    const map = {
        pdf: 'application/pdf',
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        webp: 'image/webp',
        svg: 'image/svg+xml',
        gif: 'image/gif',
        txt: 'text/plain',
        md: 'text/markdown',
        html: 'text/html',
        htm: 'text/html',
        css: 'text/css',
        js: 'text/javascript',
        json: 'application/json',
        py: 'text/x-python',
        mp4: 'video/mp4',
        webm: 'video/webm',
        mp3: 'audio/mpeg',
        pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ppt: 'application/vnd.ms-powerpoint',
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        doc: 'application/msword'
    };
    return map[ext] || 'application/octet-stream';
}

function detectWeekFromPath(filePath, fallbackWeek = 0) {
    if (!filePath) return fallbackWeek;
    const normalized = filePath.replace(/\\/g, '/');

    // 1. Khớp các từ khóa rõ ràng: Week 1, Tuần 2, Buổi 3, Session 4, Lesson 5, W06, T7, B8
    const explicitMatch = normalized.match(/(?:week|tuần|tuan|buổi|buoi|session|lesson|unit|chương|chuong|lab|bai|bài)[\s._-]*0?(\d{1,2})\b/i);
    if (explicitMatch) {
        const num = Number(explicitMatch[1]);
        if (num >= 1 && num <= 15) return num;
    }

    const shortPrefix = normalized.match(/(?:^|\/)[wWbBtTlL]0?(\d{1,2})(?=[\s._\-\/]|$)/);
    if (shortPrefix) {
        const num = Number(shortPrefix[1]);
        if (num >= 1 && num <= 15) return num;
    }

    // 2. Khớp số đứng đầu tên thư mục: e.g. "01 - Intro/slide.pdf" hoặc "2. Loops/bai.py"
    const parts = normalized.split('/');
    for (let i = 0; i < parts.length - 1; i++) {
        const folderLead = parts[i].match(/^0?(\d{1,2})(?:[\s._\-]|$)/);
        if (folderLead) {
            const num = Number(folderLead[1]);
            if (num >= 1 && num <= 15) return num;
        }
    }

    return fallbackWeek;
}

function formatFileSize(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileBadgeInfo(fileName) {
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    if (ext === 'pdf') return { icon: '📕', label: 'PDF', cls: 'bg-red-50 text-red-700 border-red-200' };
    if (['ppt', 'pptx', 'key'].includes(ext)) return { icon: '📊', label: 'SLIDE', cls: 'bg-orange-50 text-orange-700 border-orange-200' };
    if (['doc', 'docx'].includes(ext)) return { icon: '📘', label: 'DOC', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) return { icon: '🖼️', label: 'ẢNH', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    if (['py', 'js', 'html', 'css', 'json', 'sb3', 'txt', 'md'].includes(ext)) return { icon: '💻', label: ext.toUpperCase(), cls: 'bg-slate-100 text-slate-700 border-slate-300' };
    if (['mp4', 'webm', 'mp3'].includes(ext)) return { icon: '🎬', label: 'MEDIA', cls: 'bg-purple-50 text-purple-700 border-purple-200' };
    return { icon: '📄', label: ext ? ext.toUpperCase() : 'FILE', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
}

function initMaterialsDragDrop() {
    const area = document.getElementById('material-drag-area');
    if (!area) return;

    ['dragenter', 'dragover'].forEach(evtName => {
        area.addEventListener(evtName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            area.classList.add('border-emerald-600', 'bg-emerald-50/70');
        });
    });

    ['dragleave', 'drop'].forEach(evtName => {
        area.addEventListener(evtName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            area.classList.remove('border-emerald-600', 'bg-emerald-50/70');
        });
    });

    area.addEventListener('drop', (e) => {
        const files = e.dataTransfer?.files;
        if (files && files.length > 0) {
            processUploadedMaterialFiles(files);
        }
    });
}

function handleMaterialUpload(event) {
    const files = event.target?.files;
    if (files && files.length > 0) {
        processUploadedMaterialFiles(files);
    }
    if (event.target) event.target.value = '';
}

async function processUploadedMaterialFiles(fileList) {
    const progressEl = document.getElementById('material-upload-progress');
    const courseName = (document.getElementById('material-course-name')?.value || '').trim() || 'Giáo án chung';
    const defaultWeek = Number(document.getElementById('material-default-week')?.value) || 0;

    if (progressEl) {
        progressEl.textContent = '⏳ Đang xử lý và giải nén tài liệu...';
        progressEl.classList.remove('hidden');
    }

    let addedCount = 0;
    const files = Array.from(fileList);

    try {
        for (const file of files) {
            const isZip = file.name.toLowerCase().endsWith('.zip');
            if (isZip) {
                if (typeof JSZip === 'undefined') {
                    showToast('Thư viện giải nén JSZip chưa sẵn sàng (kiểm tra mạng)!', 'error');
                    continue;
                }
                const zip = await JSZip.loadAsync(file);
                const entries = Object.values(zip.files);

                for (const entry of entries) {
                    if (entry.dir) continue;
                    const entryName = entry.name;
                    if (entryName.startsWith('__MACOSX/') || entryName.endsWith('.DS_Store') || entryName.split('/').pop().startsWith('._')) {
                        continue;
                    }

                    const baseName = entryName.split('/').pop();
                    if (!baseName) continue;

                    if (progressEl) {
                        progressEl.textContent = `📦 Đang tách: ${entryName}...`;
                    }

                    const rawBlob = await entry.async('blob');
                    const mimeType = guessMimeType(baseName);
                    const typedBlob = new Blob([rawBlob], { type: mimeType });
                    const week = detectWeekFromPath(entryName, defaultWeek);

                    await putMaterialToDB({
                        id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                        courseName,
                        week,
                        fileName: baseName,
                        relativePath: entryName,
                        size: typedBlob.size,
                        mimeType,
                        blob: typedBlob,
                        uploadedAt: new Date().toISOString()
                    });
                    addedCount++;
                }
            } else {
                const mimeType = file.type || guessMimeType(file.name);
                const week = detectWeekFromPath(file.name, defaultWeek);
                await putMaterialToDB({
                    id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                    courseName,
                    week,
                    fileName: file.name,
                    relativePath: file.name,
                    size: file.size,
                    mimeType,
                    blob: file,
                    uploadedAt: new Date().toISOString()
                });
                addedCount++;
            }
        }

        if (progressEl) {
            progressEl.textContent = `✅ Đã tách & lưu thành công ${addedCount} tài liệu vào kho "${courseName}"!`;
            setTimeout(() => progressEl.classList.add('hidden'), 4000);
        }
        showToast(`Đã lưu ${addedCount} tài liệu vào kho bài giảng!`, 'success');
        await renderMaterialsLibrary();
    } catch (err) {
        console.error('Lỗi giải nén/lưu tài liệu:', err);
        if (progressEl) {
            progressEl.textContent = `❌ Có lỗi khi xử lý file: ${err.message}`;
        }
        showToast('Không thể giải nén file!', 'error');
    }
}

async function renderMaterialsLibrary() {
    const container = document.getElementById('materials-library-container');
    const courseFilterEl = document.getElementById('material-filter-course');
    const searchEl = document.getElementById('material-search-input');
    const badgeEl = document.getElementById('materials-storage-badge');
    const datalistEl = document.getElementById('material-course-suggestions');
    if (!container) return;

    const allItems = await getAllMaterialsFromDB();

    // Cập nhật gợi ý tên khóa học từ danh sách lớp đang dạy
    if (datalistEl) {
        const courseTitles = new Set(['PTI16', 'Scratch K12', 'Web Frontend', 'Python AI']);
        state.courses.forEach(c => { if (c.title) courseTitles.add(c.title); });
        allItems.forEach(m => { if (m.courseName) courseTitles.add(m.courseName); });
        datalistEl.innerHTML = [...courseTitles].map(t => `<option value="${t.replace(/"/g, '&quot;')}">`).join('');
    }

    // Cập nhật bộ lọc khóa học
    const courseSet = new Set(allItems.map(m => m.courseName || 'Giáo án chung'));
    if (courseFilterEl) {
        const prev = courseFilterEl.value || 'ALL';
        courseFilterEl.innerHTML = `<option value="ALL">Tất cả khóa học (${allItems.length})</option>` +
            [...courseSet].map(c => `<option value="${c.replace(/"/g, '&quot;')}" ${c === prev ? 'selected' : ''}>${c}</option>`).join('');
    }

    const totalBytes = allItems.reduce((s, m) => s + (m.size || 0), 0);
    if (badgeEl) {
        badgeEl.textContent = `${allItems.length} tài liệu • ${formatFileSize(totalBytes)}`;
    }

    const selectedCourse = courseFilterEl ? courseFilterEl.value : 'ALL';
    const keyword = (searchEl ? searchEl.value : '').trim().toLowerCase();

    const filtered = allItems.filter(m => {
        if (selectedCourse !== 'ALL' && m.courseName !== selectedCourse) return false;
        if (keyword && !m.fileName.toLowerCase().includes(keyword) && !(m.relativePath || '').toLowerCase().includes(keyword)) {
            return false;
        }
        return true;
    });

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="p-12 text-center text-slate-400 bg-white rounded-3xl border border-dashed border-slate-200">
                <span class="text-4xl block mb-2">📂</span>
                <p class="font-bold text-slate-700">${allItems.length === 0 ? 'Kho tài liệu đang trống' : 'Không tìm thấy tài liệu phù hợp'}</p>
                <p class="text-xs text-slate-400 mt-1">Kéo thả file <code>.zip</code> giáo án vào khung phía trên — hệ thống sẽ tự giải nén và chia sẵn theo từng Tuần!</p>
            </div>
        `;
        return;
    }

    // Nhóm theo tuần: 1..15, rồi 0 (Tài liệu chung)
    const weekGroups = new Map();
    for (let w = 1; w <= 15; w++) weekGroups.set(w, []);
    weekGroups.set(0, []);

    filtered.forEach(item => {
        const w = (item.week >= 1 && item.week <= 15) ? item.week : 0;
        weekGroups.get(w).push(item);
    });

    container.innerHTML = '';
    weekGroups.forEach((items, weekNum) => {
        if (items.length === 0) return;

        items.sort((a, b) => a.fileName.localeCompare(b.fileName));
        const weekTitle = weekNum === 0 ? '📌 Tài liệu chung (Chưa phân tuần)' : `📘 Tuần ${weekNum}`;

        const card = document.createElement('div');
        card.className = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden';

        const rowsHtml = items.map(item => {
            const badge = getFileBadgeInfo(item.fileName);
            const weekOpts = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
                .map(w => `<option value="${w}" ${Number(item.week) === w ? 'selected' : ''}>${w === 0 ? 'Chung' : `Tuần ${w}`}</option>`)
                .join('');
            return `
                <div class="p-3 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/80 transition-colors">
                    <div class="flex items-start gap-3 min-w-0">
                        <span class="text-xl flex-shrink-0 mt-0.5">${badge.icon}</span>
                        <div class="min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                                <span class="font-bold text-slate-800 text-xs sm:text-sm break-all">${item.fileName}</span>
                                <span class="px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${badge.cls}">${badge.label}</span>
                            </div>
                            <div class="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                                <span class="font-semibold text-emerald-800">📚 ${item.courseName}</span>
                                <span>•</span>
                                <span class="font-mono">${formatFileSize(item.size)}</span>
                                ${item.relativePath && item.relativePath !== item.fileName ? `<span class="hidden md:inline text-slate-400 truncate max-w-xs">• ${item.relativePath}</span>` : ''}
                            </div>
                        </div>
                    </div>
                    <div class="flex items-center gap-1.5 self-end sm:self-center flex-shrink-0">
                        <select onchange="changeMaterialWeek('${item.id}', this.value)" title="Đổi tuần cho tài liệu" class="px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold bg-white text-slate-600 outline-none">
                            ${weekOpts}
                        </select>
                        <button type="button" onclick="previewMaterial('${item.id}')" class="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs border border-emerald-200 transition-colors">
                            👁️ Xem
                        </button>
                        <button type="button" onclick="downloadMaterial('${item.id}')" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors">
                            ⬇️ Tải
                        </button>
                        <button type="button" onclick="deleteMaterial('${item.id}')" class="px-2 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs border border-red-200 transition-colors" title="Xóa file">
                            🗑️
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        card.innerHTML = `
            <div class="px-5 py-3 bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between">
                <h3 class="font-extrabold text-sm text-slate-800">${weekTitle}</h3>
                <span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">${items.length} file</span>
            </div>
            <div class="divide-y divide-slate-100">${rowsHtml}</div>
        `;
        container.appendChild(card);
    });
}

async function changeMaterialWeek(id, newWeek) {
    const items = await getAllMaterialsFromDB();
    const target = items.find(m => m.id === id);
    if (!target) return;
    target.week = Number(newWeek) || 0;
    await putMaterialToDB(target);
    await renderMaterialsLibrary();
    showToast(`Đã chuyển "${target.fileName}" sang ${target.week === 0 ? 'Tài liệu chung' : `Tuần ${target.week}`}`, 'info');
}

async function downloadMaterial(id) {
    const items = await getAllMaterialsFromDB();
    const item = items.find(m => m.id === id);
    if (!item || !item.blob) return;

    const url = URL.createObjectURL(item.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function previewMaterial(id) {
    const items = await getAllMaterialsFromDB();
    const item = items.find(m => m.id === id);
    if (!item || !item.blob) return;

    const modal = document.getElementById('material-preview-modal');
    const titleEl = document.getElementById('material-preview-title');
    const metaEl = document.getElementById('material-preview-meta');
    const bodyEl = document.getElementById('material-preview-body');
    const dlBtn = document.getElementById('material-preview-download-btn');
    if (!modal || !bodyEl) return;

    if (activePreviewObjectUrl) {
        URL.revokeObjectURL(activePreviewObjectUrl);
        activePreviewObjectUrl = null;
    }

    if (titleEl) titleEl.textContent = item.fileName;
    if (metaEl) metaEl.textContent = `${item.courseName} • ${item.week > 0 ? `Tuần ${item.week}` : 'Tài liệu chung'} • ${formatFileSize(item.size)}`;
    if (dlBtn) dlBtn.onclick = () => downloadMaterial(id);

    const ext = (item.fileName.split('.').pop() || '').toLowerCase();
    const mime = item.mimeType || guessMimeType(item.fileName);
    activePreviewObjectUrl = URL.createObjectURL(item.blob);

    if (ext === 'pdf' || mime === 'application/pdf') {
        bodyEl.innerHTML = `<iframe src="${activePreviewObjectUrl}" class="w-full h-full rounded-xl border border-slate-200 bg-white"></iframe>`;
    } else if (mime.startsWith('image/')) {
        bodyEl.innerHTML = `<img src="${activePreviewObjectUrl}" alt="${item.fileName}" class="max-w-full max-h-full object-contain rounded-xl shadow-md">`;
    } else if (mime.startsWith('video/')) {
        bodyEl.innerHTML = `<video src="${activePreviewObjectUrl}" controls class="max-w-full max-h-full rounded-xl shadow-md"></video>`;
    } else if (mime.startsWith('audio/')) {
        bodyEl.innerHTML = `<audio src="${activePreviewObjectUrl}" controls class="w-full max-w-md"></audio>`;
    } else if (['txt', 'md', 'html', 'htm', 'css', 'js', 'json', 'py', 'csv'].includes(ext) || mime.startsWith('text/')) {
        const textContent = await item.blob.text();
        const escaped = textContent.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        bodyEl.innerHTML = `<pre class="w-full h-full overflow-auto p-4 bg-slate-900 text-emerald-200 rounded-xl font-mono text-xs leading-relaxed text-left">${escaped}</pre>`;
    } else {
        bodyEl.innerHTML = `
            <div class="text-center p-8 bg-white rounded-2xl border border-slate-200 max-w-md space-y-3">
                <div class="text-4xl">📄</div>
                <div class="font-bold text-slate-800 text-sm">Định dạng .${ext.toUpperCase()} không hỗ trợ xem trước trực tiếp trên trình duyệt</div>
                <p class="text-xs text-slate-500">Bạn hãy bấm nút <b>"⬇️ Tải xuống"</b> ở góc trên để mở bằng PowerPoint / Word / phần mềm chuyên dụng nhé!</p>
                <button type="button" onclick="downloadMaterial('${id}')" class="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs">⬇️ Tải xuống ngay</button>
            </div>
        `;
    }

    modal.classList.remove('hidden');
}

function closeMaterialPreviewModal() {
    const modal = document.getElementById('material-preview-modal');
    const bodyEl = document.getElementById('material-preview-body');
    if (modal) modal.classList.add('hidden');
    if (bodyEl) bodyEl.innerHTML = '';
    if (activePreviewObjectUrl) {
        URL.revokeObjectURL(activePreviewObjectUrl);
        activePreviewObjectUrl = null;
    }
}

async function deleteMaterial(id) {
    await deleteMaterialFromDB(id);
    await renderMaterialsLibrary();
    showToast('Đã xóa tài liệu!', 'info');
}

async function clearAllMaterials() {
    if (!confirm('Bạn có chắc muốn xóa toàn bộ tài liệu bài giảng đã lưu trong trình duyệt?')) return;
    await clearMaterialsDB();
    await renderMaterialsLibrary();
    showToast('Đã dọn sạch kho tài liệu!', 'info');
}

window.handleMaterialUpload = handleMaterialUpload;
window.renderMaterialsLibrary = renderMaterialsLibrary;
window.changeMaterialWeek = changeMaterialWeek;
window.downloadMaterial = downloadMaterial;
window.previewMaterial = previewMaterial;
window.closeMaterialPreviewModal = closeMaterialPreviewModal;
window.deleteMaterial = deleteMaterial;
window.clearAllMaterials = clearAllMaterials;
