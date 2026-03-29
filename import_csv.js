const fs = require('fs');
const path = require('path');
const db = require('./database');

const csvPath = path.join(__dirname, '2026-03-21T18-41_export.csv');
const content = fs.readFileSync(csvPath, 'utf-8');
const lines = content.split('\n');

const run = (query, params) => new Promise((resolve, reject) => {
    db.run(query, params, function(err) {
        if (err) reject(err);
        else resolve(this);
    });
});

async function importData() {
    console.log('Veriler içe aktarılıyor...');
    await run('BEGIN TRANSACTION', []);
    let count = 0;
    
    for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        const parts = lines[i].split(',');
        if (parts.length < 7) continue;
        
        const ad = parts[1];
        const soyad = parts[2];
        const tcno = parts[3];
        const eposta = parts[4];
        const telefon = parts[5];
        const tecrube = parseInt(parts[6]) || 0;
        const sifre = '123';
        const rol = 'Aday';
        const cv_yolu = `C:\\CVs\\${ad}_${soyad}_CV.pdf`;

        try {
            const res = await run(
                `INSERT OR IGNORE INTO Kisiler (Ad, Soyad, TCNo, Eposta, Telefon, Sifre, Rol) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [ad, soyad, tcno, eposta, telefon, sifre, rol]
            );
            
            if (res.changes > 0) {
                const kisiId = res.lastID;
                const res2 = await run(`INSERT INTO Adaylar (KisiID, CV_Yolu, TecrubeYili) VALUES (?, ?, ?)`, [kisiId, cv_yolu, tecrube]);
                const adayId = res2.lastID;
                
                // Mülakat atanabilmesi için bir başvuruya ihtiyaçları var
                // Bu 10 bin adayı otomatik olarak Sistemdeki ID 1 ilanına (Backend) başvurmuş olarak kaydediyoruz.
                await run(`INSERT INTO Basvurular (AdayID, IlanID, Statu) VALUES (?, 1, 'Beklemede')`, [adayId]);
                count++;
            }
        } catch(e) {
            // ignore
        }
    }
    
    await run('COMMIT', []);
    console.log(`${count} adet aday, başarıyla eklendi ve Backend Developer ilanına başvuru yaptırıldı!`);
    process.exit(0);
}

// Ensure database init is complete before running
setTimeout(() => {
    importData().catch(e => { console.error('Hata:', e); process.exit(1); });
}, 500);
