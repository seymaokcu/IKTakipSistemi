const express = require('express');
const session = require('express-session');
const path = require('path');
const db = require('./database');
const multer = require('multer');

// Configure multer
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, path.join(__dirname, 'public', 'uploads'))
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
        cb(null, uniqueSuffix + '-' + file.originalname)
    }
});
const upload = multer({ storage: storage });

const app = express();
const PORT = 3000;

// Settings
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: 'hr_takip_gizli_anahtar',
    resave: false,
    saveUninitialized: true
}));

// Auth Middleware
function requireAuth(role) {
    return (req, res, next) => {
        if (!req.session.user) {
            return res.redirect('/login');
        }
        if (role && req.session.user.Rol !== role) {
            return res.status(403).send('Bu sayfaya erişim yetkiniz yok.');
        }
        next();
    };
}

// Routes
app.get('/', (req, res) => {
    res.redirect('/login');
});

// Login
app.get('/login', (req, res) => {
    res.render('login', { error: null });
});

app.post('/login', (req, res) => {
    const { tcno, sifre } = req.body;
    db.get('SELECT * FROM Kisiler WHERE TCNo = ? AND Sifre = ?', [tcno, sifre], (err, user) => {
        if (err || !user) {
            return res.render('login', { error: 'Hatalı TC No veya Şifre' });
        }
        
        req.session.user = user;
        
        if (user.Rol === 'Aday') res.redirect('/aday');
        else if (user.Rol === 'Personel') res.redirect('/personel');
        else if (user.Rol === 'Yonetici') res.redirect('/yonetici');
        else res.redirect('/login');
    });
});

// Register (Kadidate)
app.get('/register', (req, res) => {
    res.render('register');
});

app.post('/register', (req, res) => {
    const { ad, soyad, tcno, eposta, telefon, sifre, cv_yolu, tecrube } = req.body;
    
    // Begin Transaction conceptually (using sequential callbacks for simplicity)
    db.run("INSERT INTO Kisiler (Ad, Soyad, TCNo, Eposta, Telefon, Sifre, Rol) VALUES (?, ?, ?, ?, ?, ?, 'Aday')", [ad, soyad, tcno, eposta, telefon, sifre], function(err) {
        if (err) {
            if (err.message.includes('UNIQUE')) {
                return res.send('<script>alert("Hata: Girdiğiniz TC Kimlik Numarası sistemde zaten kayıtlı. Lütfen farklı bir TC kimlik numarası giriniz."); window.history.back();</script>');
            }
            return res.send('<script>alert("Kayıt olurken hata oluştu: ' + err.message + '"); window.history.back();</script>');
        }
        
        const kisiId = this.lastID;
        db.run("INSERT INTO Adaylar (KisiID, CV_Yolu, TecrubeYili) VALUES (?, ?, ?)", [kisiId, cv_yolu, tecrube], function(err2) {
            if (err2) return res.send('<script>alert("Aday bilgisi eklenirken hata: ' + err2.message + '"); window.history.back();</script>');
            
            if (req.session.user && req.session.user.Rol === 'Personel') {
                res.redirect('/personel/adaylar');
            } else if (req.session.user && req.session.user.Rol === 'Yonetici') {
                res.redirect('/yonetici/adaylar');
            } else {
                res.redirect('/login');
            }
        });
    });
});

// Logout
app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/login');
});

// --- Aday Portalı ---
app.get('/aday', requireAuth('Aday'), (req, res) => {
    // AdayID bulalım
    db.get('SELECT AdayID FROM Adaylar WHERE KisiID = ?', [req.session.user.KisiID], (err, aday) => {
        if (err || !aday) return res.send('Aday kaydı bulunamadı.');
        const adayId = aday.AdayID;

        // Açık ilanları listele
        db.all("SELECT I.*, B.BirimAdi FROM Is_Ilanlari I JOIN Birimler B ON I.BirimID = B.BirimID", [], (err, ilanlar) => {
            
            // Başvurularını listele
            db.all("SELECT B.BasvuruID, B.BasvuruTarihi, B.Statu, I.PozisyonAdi, M.MulakatID, M.TarihSaat, M.Mekan, M.AdayDurumu, M.Puan FROM Basvurular B JOIN Is_Ilanlari I ON B.IlanID = I.IlanID LEFT JOIN Mulakatlar M ON B.BasvuruID = M.BasvuruID WHERE B.AdayID = ?", [adayId], (err, basvurular) => {
                
                // Teklifleri listele
                db.all("SELECT T.*, I.PozisyonAdi FROM Teklifler T JOIN Basvurular B ON T.BasvuruID = B.BasvuruID JOIN Is_Ilanlari I ON B.IlanID = I.IlanID WHERE B.AdayID = ?", [adayId], (err, teklifler) => {
                    res.render('aday_dashboard', {
                        user: req.session.user,
                        adayId: adayId,
                        ilanlar: ilanlar || [],
                        basvurular: basvurular || [],
                        teklifler: teklifler || []
                    });
                });
            });
        });
    });
});

app.get('/aday/ilan/:id', requireAuth('Aday'), (req, res) => {
    db.get("SELECT I.*, B.BirimAdi FROM Is_Ilanlari I JOIN Birimler B ON I.BirimID = B.BirimID WHERE I.IlanID = ?", [req.params.id], (err, ilan) => {
        if (err || !ilan) return res.send('İlan bulunamadı.');
        res.render('ilan_detay', { user: req.session.user, ilan: ilan });
    });
});

app.post('/aday/basvuru', requireAuth('Aday'), upload.single('cv'), (req, res) => {
    const { adayId, ilanId, kvkk } = req.body;
    if (!kvkk) return res.send('<script>alert("KVKK onayı zorunludur."); window.history.back();</script>');

    db.run("INSERT INTO Basvurular (AdayID, IlanID, KVKK_Onayi) VALUES (?, ?, 1)", [adayId, ilanId], function(err) {
        if (err) return res.send('<script>alert("Başvuru sırasında hata oluştu."); window.history.back();</script>');
        
        if (req.file) {
            db.run("UPDATE Adaylar SET CV_Yolu = ? WHERE AdayID = ?", ['/uploads/' + req.file.filename, adayId]);
        }
        res.redirect('/aday');
    });
});

app.post('/aday/mulakat/yanit', requireAuth('Aday'), (req, res) => {
    const { mulakatId, yanit } = req.body; // 'Kabul Edildi' veya 'Reddedildi'
    db.run("UPDATE Mulakatlar SET AdayDurumu = ? WHERE MulakatID = ?", [yanit, mulakatId], () => {
        res.redirect('/aday');
    });
});

app.post('/aday/teklif/yanit', requireAuth('Aday'), (req, res) => {
    const { teklifId, yanit } = req.body; // 'Kabul Edildi' veya 'Reddedildi'
    db.run("UPDATE Teklifler SET Durum = ? WHERE TeklifID = ?", [yanit, teklifId], () => {
        res.redirect('/aday');
    });
});

// --- Personel Portalı ---
app.get('/personel', requireAuth('Personel'), (req, res) => {
    db.get('SELECT PersonelID, BirimID FROM Personeller WHERE KisiID = ?', [req.session.user.KisiID], (err, personel) => {
        if (err || !personel) return res.send('Personel kaydı bulunamadı.');
        const personelId = personel.PersonelID;
        const birimId = personel.BirimID;

        db.all("SELECT * FROM Birimler", [], (err, tumBirimler) => {
            db.all("SELECT I.*, B.BirimAdi FROM Is_Ilanlari I JOIN Birimler B ON I.BirimID = B.BirimID", [], (err, tumIlanlar) => {
                db.all(`SELECT B.BasvuruID, B.BasvuruTarihi, B.Statu, K.Ad, K.Soyad, I.PozisyonAdi, A.CV_Yolu
                        FROM Basvurular B
                        JOIN Adaylar A ON B.AdayID = A.AdayID
                        JOIN Kisiler K ON A.KisiID = K.KisiID
                        JOIN Is_Ilanlari I ON B.IlanID = I.IlanID
                        ORDER BY B.BasvuruTarihi DESC LIMIT 1000`, [], (err, basvurular) => {
                            
                    db.all(`SELECT M.*, K.Ad, K.Soyad, I.PozisyonAdi 
                            FROM Mulakatlar M
                            JOIN Basvurular B ON M.BasvuruID = B.BasvuruID
                            JOIN Adaylar A ON B.AdayID = A.AdayID
                            JOIN Kisiler K ON A.KisiID = K.KisiID
                            JOIN Is_Ilanlari I ON B.IlanID = I.IlanID
                            WHERE M.PersonelID = ?`, [personelId], (err, mulakatlar) => {
                                
                        res.render('personel_dashboard', {
                            user: req.session.user,
                            personelId: personelId,
                            basvurular: basvurular || [],
                            mulakatlar: mulakatlar || [],
                            birimler: tumBirimler || [],
                            ilanlar: tumIlanlar || []
                        });
                    });
                });
            });
        });
    });
});

app.post('/personel/mulakat', requireAuth('Personel'), (req, res) => {
    const { basvuruId, personelId, tarihSaat, mekan } = req.body;
    db.run("INSERT INTO Mulakatlar (BasvuruID, PersonelID, TarihSaat, Mekan) VALUES (?, ?, ?, ?)", [basvuruId, personelId, tarihSaat, mekan], (err) => {
        db.run("UPDATE Basvurular SET Statu = 'Mülakat Planlandı' WHERE BasvuruID = ?", [basvuruId], () => {
             res.redirect('/personel');
        });
    });
});

app.post('/personel/puanla', requireAuth('Personel'), (req, res) => {
    const { mulakatId, puan, notlar } = req.body;
    db.run("UPDATE Mulakatlar SET Puan = ?, Notlar = ? WHERE MulakatID = ?", [puan, notlar, mulakatId], (err) => {
        res.redirect('/personel');
    });
});

app.post('/personel/ilan-ekle', requireAuth('Personel'), (req, res) => {
    const { birimId, pozisyonAdi, gereksinimler, bitisTarihi } = req.body;
    db.run("INSERT INTO Is_Ilanlari (BirimID, PozisyonAdi, Gereksinimler, BitisTarihi) VALUES (?, ?, ?, ?)", [birimId, pozisyonAdi, gereksinimler, bitisTarihi], () => {
        res.redirect('/personel');
    });
});

app.post('/personel/ilan-sil', requireAuth('Personel'), (req, res) => {
    const { ilanId } = req.body;
    db.run("DELETE FROM Is_Ilanlari WHERE IlanID = ?", [ilanId], () => {
        res.redirect('/personel');
    });
});

app.post('/personel/birim-ekle', requireAuth('Personel'), (req, res) => {
    const { birimAdi } = req.body;
    db.run("INSERT INTO Birimler (BirimAdi) VALUES (?)", [birimAdi], () => {
        res.redirect('/personel');
    });
});

app.post('/personel/teklif', requireAuth('Personel'), (req, res) => {
    const { basvuruId, icerik } = req.body;
    db.run("INSERT INTO Teklifler (BasvuruID, Icerik) VALUES (?, ?)", [basvuruId, icerik], () => {
        db.run("UPDATE Basvurular SET Statu = 'İşe Alım Teklifi İletildi' WHERE BasvuruID = ?", [basvuruId], () => {
            res.redirect('/personel');
        });
    });
});

// --- Aday Yönetimi (Personel) ---
app.get('/personel/adaylar', requireAuth('Personel'), (req, res) => {
    const arama = req.query.q || '';
    let query = `
        SELECT A.AdayID, K.Ad, K.Soyad, K.TCNo, K.Eposta, K.Telefon, A.TecrubeYili 
        FROM Adaylar A
        JOIN Kisiler K ON A.KisiID = K.KisiID
    `;
    let params = [];
    if (arama) {
        query += ` WHERE K.Ad LIKE ? OR K.Soyad LIKE ? OR K.TCNo LIKE ?`;
        params = [`%${arama}%`, `%${arama}%`, `%${arama}%`];
    }
    query += ` ORDER BY A.AdayID DESC`; // Limit kaldırıldı, tüm adaylar listelenecek

    db.all(query, params, (err, adaylar) => {
        res.render('personel_adaylar', {
            user: req.session.user,
            adaylar: adaylar || [],
            arama: arama
        });
    });
});

app.post('/personel/adaylar/sil', requireAuth('Personel'), (req, res) => {
    const { adayId } = req.body;
    db.run("DELETE FROM Basvurular WHERE AdayID = ?", [adayId], () => {
        db.get("SELECT KisiID FROM Adaylar WHERE AdayID = ?", [adayId], (err, row) => {
            if (row) {
                db.run("DELETE FROM Adaylar WHERE AdayID = ?", [adayId], () => {
                    db.run("DELETE FROM Kisiler WHERE KisiID = ?", [row.KisiID], () => {
                         res.redirect('/personel/adaylar');
                    });
                });
            } else {
                res.redirect('/personel/adaylar');
            }
        });
    });
});

// --- Yönetici Portalı ---
app.get('/yonetici', requireAuth('Yonetici'), (req, res) => {
    // 1. Rapor: İlanlara göre toplam başvuru sayısı
    const rapor1Query = `
        SELECT B.BirimAdi, I.PozisyonAdi, COUNT(BA.BasvuruID) AS Toplam_Basvuru
        FROM Is_Ilanlari I
        JOIN Birimler B ON I.BirimID = B.BirimID
        LEFT JOIN Basvurular BA ON I.IlanID = BA.IlanID
        GROUP BY B.BirimAdi, I.PozisyonAdi
        ORDER BY Toplam_Basvuru DESC;
    `;
    
    // 2. Rapor: Adayların mülakat ortalamaları
    const rapor2Query = `
        SELECT K.Ad, K.Soyad, COUNT(M.MulakatID) AS Girilen_Mulakat_Sayisi, AVG(M.Puan) AS Ortalama_Puan
        FROM Kisiler K
        JOIN Adaylar A ON K.KisiID = A.KisiID
        JOIN Basvurular B ON A.AdayID = B.AdayID
        JOIN Mulakatlar M ON B.BasvuruID = M.BasvuruID
        GROUP BY K.Ad, K.Soyad
        HAVING AVG(M.Puan) >= 70;
    `;

    db.all(rapor1Query, [], (err, rapor1) => {
        db.all(rapor2Query, [], (err, rapor2) => {
            res.render('yonetici_dashboard', {
                user: req.session.user,
                rapor1: rapor1 || [],
                rapor2: rapor2 || []
            });
        });
    });
});

// --- Aday Yönetimi (Yönetici) ---
app.get('/yonetici/adaylar', requireAuth('Yonetici'), (req, res) => {
    const arama = req.query.q || '';
    let query = `
        SELECT A.AdayID, K.Ad, K.Soyad, K.TCNo, K.Eposta, K.Telefon, A.TecrubeYili 
        FROM Adaylar A
        JOIN Kisiler K ON A.KisiID = K.KisiID
    `;
    let params = [];
    if (arama) {
        query += ` WHERE K.Ad LIKE ? OR K.Soyad LIKE ? OR K.TCNo LIKE ?`;
        params = [`%${arama}%`, `%${arama}%`, `%${arama}%`];
    }
    query += ` ORDER BY A.AdayID DESC`; // Tüm veriler getirilecek

    db.all(query, params, (err, adaylar) => {
        res.render('yonetici_adaylar', {
            user: req.session.user,
            adaylar: adaylar || [],
            arama: arama
        });
    });
});

app.post('/yonetici/adaylar/sil', requireAuth('Yonetici'), (req, res) => {
    const { adayId } = req.body;
    db.run("DELETE FROM Basvurular WHERE AdayID = ?", [adayId], () => {
        db.get("SELECT KisiID FROM Adaylar WHERE AdayID = ?", [adayId], (err, row) => {
            if (row) {
                db.run("DELETE FROM Adaylar WHERE AdayID = ?", [adayId], () => {
                    db.run("DELETE FROM Kisiler WHERE KisiID = ?", [row.KisiID], () => {
                         res.redirect('/yonetici/adaylar');
                    });
                });
            } else {
                res.redirect('/yonetici/adaylar');
            }
        });
    });
});

app.listen(PORT, () => {
    console.log('Sunucu http://localhost:' + PORT + ' adresinde çalışıyor.');
});
