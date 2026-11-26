// 全局变量
let reminders = [];
let checkTimer = null;

// 页面加载
document.addEventListener('DOMContentLoaded', function () {
    loadReminders();
    initTabs();
    initForm();
    startReminderChecker();
    requestNotificationPermission();
});

// 请求浏览器通知权限
function requestNotificationPermission() {
    if (Notification && Notification.permission === 'default') {
        Notification.requestPermission();
    }
}

// 标签页切换
function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', function () {
            // 移除所有激活状态
            tabBtns.forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            
            // 显示对应内容区
            const tabId = this.getAttribute('data-tab');
            document.querySelectorAll('.reminder-list').forEach(list => {
                list.classList.remove('active-tab');
            });
            document.getElementById(tabId + 'List').classList.add('active-tab');
        });
    });
}

// 表单提交
function initForm() {
    const form = document.getElementById('reminderForm');
    form.addEventListener('submit', function (e) {
        e.preventDefault();
        addReminder();
    });
}

// 添加提醒
function addReminder() {
    const title = document.getElementById('title').value.trim();
    const content = document.getElementById('content').value.trim();
    const remindTime = document.getElementById('remindTime').value;
    const repeat = document.getElementById('repeat').value;

    if (!title || !remindTime) {
        alert('请填写标题和提醒时间！');
        return;
    }

    const reminder = {
        id: Date.now(),
        title: title,
        content: content,
        time: remindTime,
        repeat: repeat,
        completed: false,
        createdAt: new Date().toISOString()
    };

    reminders.push(reminder);
    saveReminders();
    renderReminders();

    // 重置表单
    document.getElementById('title').value = '';
    document.getElementById('content').value = '';
    document.getElementById('remindTime').value = '';
    document.getElementById('repeat').value = 'once';

    showToast('✅ 提醒保存成功！');
}

// 显示短暂提示
function showToast(msg) {
    const toast = document.createElement('div');
    toast.style.cssText = `
        position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
        background: #67c23a; color: white; padding: 10px 20px; border-radius: 6px;
        z-index: 1000; font-size: 0.95rem;
    `;
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2000);
}

// 渲染列表
function renderReminders() {
    const pendingList = document.getElementById('pendingList');
    const completedList = document.getElementById('completedList');

    const pending = reminders.filter(r => !r.completed).sort((a, b) => new Date(a.time) - new Date(b.time));
    const completed = reminders.filter(r => r.completed).sort((a, b) => new Date(b.time) - new Date(a.time));

    // 待办列表
    pendingList.innerHTML = pending.length === 0
        ? '<p class="empty-tip">暂无待办事项，快去添加一个吧~</p>'
        : pending.map(item => createItemHTML(item, false)).join('');

    // 已完成列表
    completedList.innerHTML = completed.length === 0
        ? '<p class="empty-tip">暂无已完成事项</p>'
        : completed.map(item => createItemHTML(item, true)).join('');

    // 绑定事件
    bindItemEvents();
}

// 生成条目HTML
function createItemHTML(item, isCompleted) {
    const repeatText = {
        once: '仅一次',
        daily: '每天',
        weekly: '每周',
        monthly: '每月'
    };
    const displayTime = new Date(item.time).toLocaleString('zh-CN', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit'
    });

    return `
        <div class="reminder-item ${isCompleted ? 'completed' : ''}" data-id="${item.id}">
            <h3>${escapeHTML(item.title)}</h3>
            ${item.content ? `<p class="desc">${escapeHTML(item.content)}</p>` : ''}
            <p class="time">🕒 ${displayTime} · ${repeatText[item.repeat]}</p>
            <div class="reminder-actions">
                ${!isCompleted
                    ? `<button class="btn success-btn complete-btn" data-id="${item.id}">✓ 完成</button>`
                    : ''
                }
                <button class="btn edit-btn edit-btn-item" data-id="${item.id}">✏️ 编辑</button>
                <button class="btn danger-btn delete-btn" data-id="${item.id}">🗑️ 删除</button>
            </div>
        </div>
    `;
}

// HTML转义，防止XSS
function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// 绑定条目按钮事件
function bindItemEvents() {
    // 完成
    document.querySelectorAll('.complete-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const id = parseInt(this.getAttribute('data-id'));
            completeReminder(id);
        });
    });

    // 删除
    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const id = parseInt(this.getAttribute('data-id'));
            if (confirm('确定删除这条提醒吗？')) {
                deleteReminder(id);
            }
        });
    });

    // 编辑
    document.querySelectorAll('.edit-btn-item').forEach(btn => {
        btn.addEventListener('click', function () {
            const id = parseInt(this.getAttribute('data-id'));
            editReminder(id);
        });
    });
}

// 完成提醒
function completeReminder(id) {
    const reminder = reminders.find(r => r.id === id);
    if (!reminder) return;

    reminder.completed = true;

    // 重复提醒：自动生成下一次
    if (reminder.repeat !== 'once') {
        const nextTime = getNextTime(reminder.time, reminder.repeat);
        const newReminder = {
            id: Date.now(),
            title: reminder.title,
            content: reminder.content,
            time: nextTime,
            repeat: reminder.repeat,
            completed: false,
            createdAt: new Date().toISOString()
        };
        reminders.push(newReminder);
    }

    saveReminders();
    renderReminders();
}

// 计算下一次提醒时间
function getNextTime(currentTime, repeatType) {
    const t = new Date(currentTime);
    switch (repeatType) {
        case 'daily': t.setDate(t.getDate() + 1); break;
        case 'weekly': t.setDate(t.getDate() + 7); break;
        case 'monthly': t.setMonth(t.getMonth() + 1); break;
    }
    const year = t.getFullYear();
    const month = String(t.getMonth() + 1).padStart(2, '0');
    const day = String(t.getDate()).padStart(2, '0');
    const hour = String(t.getHours()).padStart(2, '0');
    const minute = String(t.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hour}:${minute}`;
}

// 删除提醒
function deleteReminder(id) {
    reminders = reminders.filter(r => r.id !== id);
    saveReminders();
    renderReminders();
}

// 编辑提醒
function editReminder(id) {
    const reminder = reminders.find(r => r.id === id);
    if (!reminder) return;

    const newTitle = prompt('请输入新标题：', reminder.title);
    if (newTitle === null) return;
    const newContent = prompt('请输入新内容：', reminder.content);
    if (newContent === null) return;
    const newTime = prompt('请输入新时间（格式：YYYY-MM-DDTHH:MM）：', reminder.time);
    if (newTime === null) return;

    reminder.title = newTitle.trim() || reminder.title;
    reminder.content = newContent.trim();
    reminder.time = newTime.trim();

    saveReminders();
    renderReminders();
    showToast('✅ 已更新！');
}

// 保存到本地存储
function saveReminders() {
    localStorage.setItem('reminders', JSON.stringify(reminders));
}

// 从本地存储读取
function loadReminders() {
    const saved = localStorage.getItem('reminders');
    if (saved) {
        reminders = JSON.parse(saved);
    }
    renderReminders();
}

// 启动提醒检查器
function startReminderChecker() {
    if (checkTimer) clearInterval(checkTimer);
    
    let triggeredIds = new Set(); // 避免重复提醒
    
    checkTimer = setInterval(function () {
        const now = new Date();
        
        reminders.forEach(r => {
            if (r.completed) return;
            
            const remindTime = new Date(r.time);
            if (now >= remindTime && !triggeredIds.has(r.id)) {
                triggeredIds.add(r.id);
                showReminderPopup(r);
            }
        });
    }, 1000); // 每秒检查一次
}

// 显示提醒弹窗
function showReminderPopup(reminder) {
    // 播放提示音
    try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        oscillator.frequency.value = 800;
        oscillator.type = 'sine';
        gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.8);
        oscillator.start(audioCtx.currentTime);
        oscillator.stop(audioCtx.currentTime + 0.8);
    } catch (e) {}

    // 浏览器通知
    if (Notification && Notification.permission === 'granted') {
        new Notification('🔔 时间到！' + reminder.title, {
            body: reminder.content || '记得去完成这件事哦~',
            icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">⏰</text></svg>'
        });
    }

    // 页面弹窗
    const modal = document.getElementById('alertModal');
    document.getElementById('modalTitle').textContent = reminder.title;
    document.getElementById('modalContent').textContent = reminder.content || '记得去完成这件事哦~';
    modal.classList.remove('hidden');
}

// 关闭弹窗
document.getElementById('closeModal').addEventListener('click', function () {
    document.getElementById('alertModal').classList.add('hidden');
});
