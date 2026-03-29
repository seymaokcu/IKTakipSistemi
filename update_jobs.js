const db = require('./database');

const run = (query, params) => new Promise((resolve, reject) => {
    db.run(query, params, function(err) {
        if (err) reject(err);
        else resolve(this);
    });
});
const all = (query, params) => new Promise((resolve, reject) => {
    db.all(query, params, function(err, rows) {
        if (err) reject(err);
        else resolve(rows);
    });
});

async function update() {
    console.log('İş ilanları ekleniyor...');
    // Ekle toplam 9 yeni ilan (1 zaten vardı = Toplam 10)
    await run(`INSERT INTO Is_Ilanlari (BirimID, PozisyonAdi, YayinTarihi, BitisTarihi) VALUES 
        (1, 'Frontend Developer (React)', date('now'), '2026-12-31'),
        (1, 'Veritabanı Yöneticisi (SQL)', date('now'), '2026-12-31'),
        (2, 'İşe Alım Uzmanı', date('now'), '2026-12-31'),
        (2, 'İK Danışmanı', date('now'), '2026-12-31'),
        (3, 'Dijital Pazarlama Yöneticisi', date('now'), '2026-12-31'),
        (3, 'Sosyal Medya Uzmanı', date('now'), '2026-12-31'),
        (1, 'Siber Güvenlik Uzmanı', date('now'), '2026-12-31'),
        (2, 'Bodro Uzmanı', date('now'), '2026-12-31'),
        (3, 'Halkla İlişkiler Müdürü', date('now'), '2026-12-31')
    `);

    console.log('Tüm başvurular alınıyor...');
    const basvurular = await all(`SELECT BasvuruID FROM Basvurular`);
    
    console.log(`${basvurular.length} başvuru 10 farklı ilana rastgele dağıtılıyor...`);
    
    await run('BEGIN TRANSACTION');
    let count = 0;
    for (const b of basvurular) {
        const rIlan = Math.floor(Math.random() * 10) + 1; // random 1-10 arası ilan
        await run(`UPDATE Basvurular SET IlanID = ? WHERE BasvuruID = ?`, [rIlan, b.BasvuruID]);
        count++;
    }
    await run('COMMIT');
    console.log(`Dağıtım tamamlandı. ${count} adet adayın başvuru rolleri değiştirildi.`);
    process.exit(0);
}

setTimeout(() => update().catch(e => {console.error(e); process.exit(1);}), 500);
