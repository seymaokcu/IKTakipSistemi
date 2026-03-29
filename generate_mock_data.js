const db = require('./database');
const { fakerTR: faker } = require('@faker-js/faker');

const run = (query, params) => new Promise((resolve, reject) => {
    db.run(query, params, function(err) {
        if (err) reject(err);
        else resolve(this);
    });
});

async function generateData() {
    console.log('10.000 aday verisi üretiliyor ve veritabanına ekleniyor. Bu işlem ortalama 10-20 saniye sürebilir...');
    
    // Performansı artırmak için TRANSACTION kullanıyoruz.
    await run('BEGIN TRANSACTION', []);
    let count = 0;
    
    // Benzersiz ve çakışmayan TC numaraları için yüksek bir temel rakamdan başlıyoruz
    let currentTc = 20000000000;
    
    for (let i = 0; i < 10000; i++) {
        const ad = faker.person.firstName();
        const soyad = faker.person.lastName();
        const tcno = currentTc.toString();
        currentTc++;
        
        const eposta = faker.internet.email({ firstName: ad, lastName: soyad }).toLowerCase();
        const telefon = faker.phone.number('05## ### ## ##');
        const tecrube = faker.number.int({ min: 0, max: 15 });
        const sifre = '123';
        const rol = 'Aday';
        const cv_yolu = `/uploads/${ad}_${soyad}_CV.pdf`;

        try {
            const res = await run(
                `INSERT OR IGNORE INTO Kisiler (Ad, Soyad, TCNo, Eposta, Telefon, Sifre, Rol) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [ad, soyad, tcno, eposta, telefon, sifre, rol]
            );
            
            if (res.changes > 0) {
                const kisiId = res.lastID;
                const resAday = await run(`INSERT INTO Adaylar (KisiID, CV_Yolu, TecrubeYili) VALUES (?, ?, ?)`, [kisiId, cv_yolu, tecrube]);
                const adayId = resAday.lastID;
                
                // Mülakat atanabilmesi ve sistemde görünmesi için 1 ID'li ilana başvuru yaptırıyoruz. 
                // Yeni şemadaki KVKK_Onayi alanını da ekliyoruz.
                await run(`INSERT INTO Basvurular (AdayID, IlanID, KVKK_Onayi, Statu) VALUES (?, 1, 1, 'Beklemede')`, [adayId]);
                count++;
            }
        } catch(e) {
            console.error(`Satır ${i} hatası:`, e.message);
        }
        
        if (i > 0 && i % 2500 === 0) {
            console.log(`${i} aday başarıyla üretildi ve eklendi...`);
        }
    }
    
    await run('COMMIT', []);
    console.log(`\nTamamlandı! Toplam ${count} adet aday başarıyla eklendi ve Backend Developer ilanına (IlanID: 1) başvuru yaptırıldı.`);
    process.exit(0);
}

// Veritabanı bağlantısının tamamen hazır olduğundan emin olmak için çok kısa bir bekleme (500ms) yapıyoruz.
setTimeout(() => {
    generateData().catch(e => { console.error('Genel Hata:', e); process.exit(1); });
}, 500);
