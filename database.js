const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'veritabani.sqlite');
const dbExists = fs.existsSync(dbPath);

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Veritabanına bağlanırken hata oluştu:', err.message);
    } else {
        console.log('SQLite veritabanına başarıyla bağlanıldı.');
        if (!dbExists) {
            console.log('Veritabanı oluşturuluyor ve örnek veriler ekleniyor...');
            initializeDB();
        }
    }
});

function initializeDB() {
    db.serialize(() => {
        // Tabloları oluştur
        db.run(`CREATE TABLE IF NOT EXISTS Birimler (
            BirimID INTEGER PRIMARY KEY AUTOINCREMENT,
            BirimAdi TEXT NOT NULL
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS Kisiler (
            KisiID INTEGER PRIMARY KEY AUTOINCREMENT,
            Ad TEXT NOT NULL,
            Soyad TEXT NOT NULL,
            TCNo TEXT UNIQUE NOT NULL,
            Eposta TEXT,
            Telefon TEXT,
            Sifre TEXT NOT NULL,
            Rol TEXT NOT NULL
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS Personeller (
            PersonelID INTEGER PRIMARY KEY AUTOINCREMENT,
            KisiID INTEGER NOT NULL REFERENCES Kisiler(KisiID),
            BirimID INTEGER NOT NULL REFERENCES Birimler(BirimID),
            Unvan TEXT
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS Adaylar (
            AdayID INTEGER PRIMARY KEY AUTOINCREMENT,
            KisiID INTEGER NOT NULL REFERENCES Kisiler(KisiID),
            CV_Yolu TEXT,
            TecrubeYili INTEGER DEFAULT 0
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS Is_Ilanlari (
            IlanID INTEGER PRIMARY KEY AUTOINCREMENT,
            BirimID INTEGER NOT NULL REFERENCES Birimler(BirimID),
            PozisyonAdi TEXT NOT NULL,
            Gereksinimler TEXT,
            YayinTarihi TEXT DEFAULT CURRENT_DATE,
            BitisTarihi TEXT
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS Basvurular (
            BasvuruID INTEGER PRIMARY KEY AUTOINCREMENT,
            AdayID INTEGER NOT NULL REFERENCES Adaylar(AdayID),
            IlanID INTEGER NOT NULL REFERENCES Is_Ilanlari(IlanID),
            KVKK_Onayi INTEGER DEFAULT 0,
            BasvuruTarihi TEXT DEFAULT CURRENT_TIMESTAMP,
            Statu TEXT DEFAULT 'Beklemede'
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS Mulakatlar (
            MulakatID INTEGER PRIMARY KEY AUTOINCREMENT,
            BasvuruID INTEGER NOT NULL REFERENCES Basvurular(BasvuruID),
            PersonelID INTEGER NOT NULL REFERENCES Personeller(PersonelID),
            TarihSaat TEXT NOT NULL,
            Mekan TEXT,
            AdayDurumu TEXT DEFAULT 'Beklemede',
            Puan INTEGER CHECK (Puan BETWEEN 0 AND 100),
            Notlar TEXT
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS Teklifler (
            TeklifID INTEGER PRIMARY KEY AUTOINCREMENT,
            BasvuruID INTEGER NOT NULL REFERENCES Basvurular(BasvuruID),
            Icerik TEXT NOT NULL,
            Durum TEXT DEFAULT 'Beklemede',
            Tarih TEXT DEFAULT CURRENT_TIMESTAMP
        )`);

        // Örnek Verileri Ekle
        db.run(`INSERT INTO Birimler (BirimAdi) VALUES ('Yazılım Geliştirme'), ('İnsan Kaynakları'), ('Pazarlama')`);

        db.run(`INSERT INTO Kisiler (Ad, Soyad, TCNo, Eposta, Telefon, Sifre, Rol) VALUES 
            ('Şeyma', 'Okçu', '10000000001', 'seyma@student.edu', '5550001122', '123', 'Aday'), 
            ('Ahmet', 'Yılmaz', '10000000002', 'ahmet.y@sirket.com', '5553334455', '123', 'Personel'),
            ('Ayşe', 'Demir', '10000000003', 'ayse.d@mail.com', '5556667788', '123', 'Aday'),
            ('Mehmet', 'Yöneten', '10000000004', 'admin@sirket.com', '5559998877', '123', 'Yonetici')
        `);

        db.run(`INSERT INTO Personeller (KisiID, BirimID, Unvan) VALUES (2, 2, 'İK Kıdemli Uzmanı')`);
        
        db.run(`INSERT INTO Adaylar (KisiID, CV_Yolu, TecrubeYili) VALUES (1, 'C:\\CVs\\seyma_cv.pdf', 3), (3, 'C:\\CVs\\ayse_cv.pdf', 5)`);
        
        db.run(`INSERT INTO Is_Ilanlari (BirimID, PozisyonAdi, Gereksinimler, YayinTarihi, BitisTarihi) VALUES (1, 'Backend Developer (Java)', 'Java, Spring Boot, SQL tecrübesi, en az 3 yıl deneyim', date('now'), '2026-12-31')`);
        
        db.run(`INSERT INTO Basvurular (AdayID, IlanID, KVKK_Onayi, Statu) VALUES (1, 1, 1, 'Mülakat Planlandı'), (2, 1, 1, 'Beklemede')`);
        
        db.run(`INSERT INTO Mulakatlar (BasvuruID, PersonelID, TarihSaat, Mekan, AdayDurumu, Puan, Notlar) VALUES (1, 1, '2026-04-15 14:00:00', 'Genel Merkez / Toplantı Odası 2', 'Kabul Edildi', 85, 'Teknik bilgisi kuvvetli, iletişimi iyi.')`);
        
        db.run(`INSERT INTO Teklifler (BasvuruID, Icerik, Durum) VALUES (1, 'Aylık net 80.000 TL maaş ve yan haklar paketi', 'Beklemede')`);
        
        console.log('Başlangıç verileri SQLite veritabanına başarıyla eklendi.');
    });
}

module.exports = db;
