const express = require('express');
const cors = require('cors');
const axios = require('axios');
const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Konfigurasi Pterodactyl
const PTERODACTYL_CONFIG = {
    PLTA_KEY: 'ptla_BNuVjeWP6toiQpNwr388C2bF8Fyp9EXsyODz6FSjA9B',
    PLTC_KEY: 'ptlc_qPsxs8gxkzGI3URPSUQhgA89pNTAfpc3yCtGuNS2RfX',
    TELEGRAM_BOT_TOKEN: '8566127327:AAG0INHTeuSoMHC8AKsL8-oAo9B-XdIJqeo',
    PTERODACTYL_API: 'https://dikaxcimol.privat.cfxcloud.com/api/application',
    LOCATION_ID: 15,
    EGG_ID: 10
};

// Helper: Kirim pesan ke Telegram
async function sendTelegramMessage(chatId, message) {
    try {
        const url = `https://api.telegram.org/bot${PTERODACTYL_CONFIG.TELEGRAM_BOT_TOKEN}/sendMessage`;
        
        const response = await axios.post(url, {
            chat_id: chatId,
            text: message,
            parse_mode: 'HTML'
        });
        
        return response.data.ok === true;
    } catch (error) {
        console.error('Error sending Telegram message:', error.message);
        return false;
    }
}

// Helper: Buat user di Pterodactyl
async function createPterodactylUser(userData, isAdmin = false) {
    try {
        const url = `${PTERODACTYL_CONFIG.PTERODACTYL_API}/users`;
        
        const userPayload = {
            username: userData.username,
            email: userData.email,
            first_name: userData.name.split(' ')[0] || userData.name,
            last_name: userData.name.split(' ').slice(1).join(' ') || 'User',
            password: userData.password,
            root_admin: isAdmin
        };
        
        const response = await axios.post(url, userPayload, {
            headers: {
                'Authorization': `Bearer ${PTERODACTYL_CONFIG.PLTA_KEY}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            }
        });
        
        return { success: true, data: response.data };
    } catch (error) {
        console.error('Error creating Pterodactyl user:', error.response?.data || error.message);
        return { 
            success: false, 
            error: error.response?.data?.errors?.[0]?.detail || error.message 
        };
    }
}

// Helper: Buat server di Pterodactyl
async function createPterodactylServer(panelData, userId) {
    try {
        const url = `${PTERODACTYL_CONFIG.PTERODACTYL_API}/servers`;
        
        const serverPayload = {
            name: `Panel ${panelData.name} - ${panelData.gb}GB`,
            user: userId,
            egg: PTERODACTYL_CONFIG.EGG_ID,
            docker_image: "ghcr.io/parkervcp/yolks:nodejs_18",
            startup: "if [[ -d .git ]] && [[ {{AUTO_UPDATE}} == \"1\" ]]; then git pull; fi; if [[ ! -z {{USER_PACKAGES}} ]]; then printf \"Installing user packages...\"; apt-get update; apt-get install -y {{USER_PACKAGES}}; fi; if [[ -f /home/container/package.json ]]; then printf \"Installing node_modules...\"; npm install; fi; {{STARTUP_COMMAND}}",
            environment: {
                USER_PACKAGES: "",
                AUTO_UPDATE: "0",
                STARTUP_COMMAND: "node index.js"
            },
            limits: {
                memory: panelData.gb * 1024, // Convert GB to MB
                swap: 0,
                disk: panelData.gb * 1024 * 2,
                io: 500,
                cpu: 100
            },
            feature_limits: {
                databases: 0,
                backups: 0,
                allocations: 1
            },
            allocation: {
                default: 1
            },
            deploy: {
                locations: [PTERODACTYL_CONFIG.LOCATION_ID],
                dedicated_ip: false,
                port_range: []
            }
        };
        
        const response = await axios.post(url, serverPayload, {
            headers: {
                'Authorization': `Bearer ${PTERODACTYL_CONFIG.PLTA_KEY}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            }
        });
        
        return { success: true, data: response.data };
    } catch (error) {
        console.error('Error creating Pterodactyl server:', error.response?.data || error.message);
        return { 
            success: false, 
            error: error.response?.data?.errors?.[0]?.detail || error.message 
        };
    }
}

// Format pesan untuk panel
function formatPanelMessage(panelData) {
    return `
🚀 <b>PANEL BARU BERHASIL DIBUAT!</b>

📛 <b>Nama:</b> ${panelData.name}
🆔 <b>Telegram ID:</b> ${panelData.telegramId}
💾 <b>Kapasitas:</b> ${panelData.gb} GB
🔑 <b>Password:</b> ${panelData.password}
🌐 <b>Domain:</b> ${panelData.domain}
📧 <b>Email:</b> ${panelData.email}
👤 <b>Username:</b> ${panelData.username}

⏰ <b>Dibuat pada:</b> ${panelData.createdAt}

✅ Panel sudah aktif dan bisa digunakan!
    `;
}

// Format pesan untuk admin
function formatAdminMessage(adminData) {
    return `
👑 <b>ADMIN PANEL BARU BERHASIL DIBUAT!</b>

📛 <b>Nama:</b> ${adminData.name}
🆔 <b>Telegram ID:</b> ${adminData.telegramId}
🔑 <b>Password:</b> ${adminData.password}
🌐 <b>Domain:</b> ${adminData.domain}
📧 <b>Email:</b> ${adminData.email}
👤 <b>Username:</b> ${adminData.username}

⏰ <b>Dibuat pada:</b> ${adminData.createdAt}

✅ Admin sudah aktif dan bisa login ke Pterodactyl!
    `;
}

// Endpoint: Buat Panel
app.post('/create-panel', async (req, res) => {
    try {
        const panelData = req.body;
        
        // 1. Buat user di Pterodactyl
        const userResult = await createPterodactylUser(panelData, false);
        
        if (!userResult.success) {
            return res.status(400).json({ 
                success: false, 
                error: `Gagal membuat user: ${userResult.error}` 
            });
        }
        
        const userId = userResult.data.attributes.id;
        
        // 2. Buat server untuk user
        const serverResult = await createPterodactylServer(panelData, userId);
        
        if (!serverResult.success) {
            return res.status(400).json({ 
                success: false, 
                error: `Gagal membuat server: ${serverResult.error}` 
            });
        }
        
        // 3. Kirim ke Telegram
        const telegramMessage = formatPanelMessage(panelData);
        const telegramSent = await sendTelegramMessage(panelData.telegramId, telegramMessage);
        
        if (!telegramSent) {
            console.warn('Gagal mengirim pesan ke Telegram, tetapi panel berhasil dibuat');
        }
        
        res.json({ 
            success: true, 
            message: 'Panel berhasil dibuat',
            telegramSent: telegramSent
        });
        
    } catch (error) {
        console.error('Error in /create-panel:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

// Endpoint: Buat Admin
app.post('/create-admin', async (req, res) => {
    try {
        const adminData = req.body;
        
        // Buat admin di Pterodactyl
        const adminResult = await createPterodactylUser(adminData, true);
        
        if (!adminResult.success) {
            return res.status(400).json({ 
                success: false, 
                error: `Gagal membuat admin: ${adminResult.error}` 
            });
        }
        
        // Kirim ke Telegram
        const telegramMessage = formatAdminMessage(adminData);
        const telegramSent = await sendTelegramMessage(adminData.telegramId, telegramMessage);
        
        if (!telegramSent) {
            console.warn('Gagal mengirim pesan ke Telegram, tetapi admin berhasil dibuat');
        }
        
        res.json({ 
            success: true, 
            message: 'Admin berhasil dibuat',
            telegramSent: telegramSent
        });
        
    } catch (error) {
        console.error('Error in /create-admin:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

// Endpoint test
app.get('/test', (req, res) => {
    res.json({ 
        success: true, 
        message: 'Backend berjalan dengan baik',
        timestamp: new Date().toISOString()
    });
});

// Jalankan server
app.listen(PORT, () => {
    console.log(`✅ Backend berjalan di http://localhost:${PORT}`);
    console.log(`📞 Endpoint tersedia:`);
    console.log(`   - POST /create-panel`);
    console.log(`   - POST /create-admin`);
    console.log(`   - GET  /test`);
});
