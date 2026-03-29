CREATE DATABASE HR_Takip_Sistemi;
GO 
USE HR_Takip_Sistemi;
GO

CREATE TABLE Birimler (
	BirimID INT PRIMARY KEY IDENTITY(1,1),
	BirimAdi NVARCHAR(50) NOT NULL
);

CREATE TABLE Kisiler (
	KisiID INT PRIMARY KEY IDENTITY(1,1),
	Ad NVARCHAR(50) NOT NULL,
	Soyad NVARCHAR(50) NOT NULL,
	TCNo CHAR(11) UNIQUE NOT NULL,
	Eposta NVARCHAR(100),
	Telefon NVARCHAR(15)
);

CREATE TABLE Personeller (	
	PersonelID INT PRIMARY KEY IDENTITY(1,1),
    KisiID INT NOT NULL FOREIGN KEY REFERENCES Kisiler(KisiID),
    BirimID INT NOT NULL FOREIGN KEY REFERENCES Birimler(BirimID),
    Unvan NVARCHAR(50)
);

CREATE TABLE Adaylar (
    AdayID INT PRIMARY KEY IDENTITY(1,1),
    KisiID INT NOT NULL FOREIGN KEY REFERENCES Kisiler(KisiID),
    CV_Yolu NVARCHAR(MAX),
    TecrubeYili INT DEFAULT 0
);

CREATE TABLE Is_Ilanlari (
    IlanID INT PRIMARY KEY IDENTITY(1,1),
    BirimID INT NOT NULL FOREIGN KEY REFERENCES Birimler(BirimID),
    PozisyonAdi NVARCHAR(100) NOT NULL,
    YayinTarihi DATE DEFAULT GETDATE(),
    BitisTarihi DATE
);

CREATE TABLE Basvurular (
    BasvuruID INT PRIMARY KEY IDENTITY(1,1),
    AdayID INT NOT NULL FOREIGN KEY REFERENCES Adaylar(AdayID),
    IlanID INT NOT NULL FOREIGN KEY REFERENCES Is_Ilanlari(IlanID),
    BasvuruTarihi DATETIME DEFAULT GETDATE(),
    Statu NVARCHAR(30) DEFAULT 'Beklemede' -- Beklemede, Mülakat Planlandý, Red vb.
);

CREATE TABLE Mulakatlar (
    MulakatID INT PRIMARY KEY IDENTITY(1,1),
    BasvuruID INT NOT NULL FOREIGN KEY REFERENCES Basvurular(BasvuruID),
    PersonelID INT NOT NULL FOREIGN KEY REFERENCES Personeller(PersonelID),
    TarihSaat DATETIME NOT NULL,
    Puan INT CHECK (Puan BETWEEN 0 AND 100), 
    Notlar NVARCHAR(MAX)
);

INSERT INTO Birimler (BirimAdi) VALUES ('Yazýlým Geliþtirme'), ('Ýnsan Kaynaklarý'), ('Pazarlama');

INSERT INTO Kisiler (Ad, Soyad, TCNo, Eposta, Telefon) 
VALUES ('Þeyma', 'Okçu', '10000000001', 'seyma@student.edu', '5550001122'), 
       ('Ahmet', 'Yýlmaz', '10000000002', 'ahmet.y@sirket.com', '5553334455'),
       ('Ayþe', 'Demir', '10000000003', 'ayse.d@mail.com', '5556667788'); 

INSERT INTO Personeller (KisiID, BirimID, Unvan) VALUES (2, 2, 'ÝK Kýdemli Uzmaný');

INSERT INTO Adaylar (KisiID, CV_Yolu, TecrubeYili) VALUES (1, 'C:\CVs\seyma_cv.pdf', 3), (3, 'C:\CVs\ayse_cv.pdf', 5);

INSERT INTO Is_Ilanlari (BirimID, PozisyonAdi, YayinTarihi, BitisTarihi) 
VALUES (1, 'Backend Developer (Java)', GETDATE(), '2026-12-31');

INSERT INTO Basvurular (AdayID, IlanID, Statu) VALUES (1, 1, 'Mülakat Planlandý'), (2, 1, 'Beklemede');

INSERT INTO Mulakatlar (BasvuruID, PersonelID, TarihSaat, Puan, Notlar) 
VALUES (1, 1, '2026-04-15 14:00:00', 85, 'Teknik bilgisi kuvvetli, iletiþimi iyi.');


SELECT 
    B.BirimAdi, 
    I.PozisyonAdi, 
    COUNT(BA.BasvuruID) AS Toplam_Basvuru
FROM Is_Ilanlari I
JOIN Birimler B ON I.BirimID = B.BirimID
LEFT JOIN Basvurular BA ON I.IlanID = BA.IlanID
GROUP BY B.BirimAdi, I.PozisyonAdi
ORDER BY Toplam_Basvuru DESC;


SELECT 
    K.Ad, 
    K.Soyad, 
    COUNT(M.MulakatID) AS Girilen_Mulakat_Sayisi,
    AVG(M.Puan) AS Ortalama_Puan
FROM Kisiler K
JOIN Adaylar A ON K.KisiID = A.KisiID
JOIN Basvurular B ON A.AdayID = B.AdayID
JOIN Mulakatlar M ON B.BasvuruID = M.BasvuruID
GROUP BY K.Ad, K.Soyad
HAVING AVG(M.Puan) >= 70; 


SELECT 
    K.Ad, 
    K.Soyad, 
    M.Puan,
    M.TarihSaat
FROM Mulakatlar M
JOIN Basvurular B ON M.BasvuruID = B.BasvuruID
JOIN Adaylar A ON B.AdayID = A.AdayID
JOIN Kisiler K ON A.KisiID = K.KisiID
WHERE M.Puan > (SELECT AVG(Puan) FROM Mulakatlar); 


SELECT 
    K.Ad + ' ' + K.Soyad AS Mulakatci_Isim,
    B.BirimAdi,
    COUNT(M.MulakatID) AS Yapilan_Mulakat_Sayisi,
    MIN(M.Puan) AS Verilen_En_Dusuk_Puan,
    MAX(M.Puan) AS Verilen_En_Yuksek_Puan
FROM Personeller P
JOIN Kisiler K ON P.KisiID = K.KisiID
JOIN Birimler B ON P.BirimID = B.BirimID
JOIN Mulakatlar M ON P.PersonelID = M.PersonelID
GROUP BY K.Ad, K.Soyad, B.BirimAdi;
GO

CREATE VIEW v_BekleyenMulakatlar AS
SELECT 
    K.Ad + ' ' + K.Soyad AS Aday_Ad_Soyad,
    I.PozisyonAdi,
    M.TarihSaat,
    P_K.Ad + ' ' + P_K.Soyad AS Mulakatci
FROM Mulakatlar M
JOIN Basvurular B ON M.BasvuruID = B.BasvuruID
JOIN Adaylar A ON B.AdayID = A.AdayID
JOIN Kisiler K ON A.KisiID = K.KisiID
JOIN Is_Ilanlari I ON B.IlanID = I.IlanID
JOIN Personeller P ON M.PersonelID = P.PersonelID
JOIN Kisiler P_K ON P.KisiID = P_K.KisiID
WHERE M.TarihSaat > GETDATE(); 
GO


CREATE FUNCTION fn_AdayBasvuruSayisi (@AdayID INT)
RETURNS INT
AS
BEGIN
    DECLARE @Toplam INT;
    SELECT @Toplam = COUNT(*) FROM Basvurular WHERE AdayID = @AdayID;
    RETURN @Toplam;
END;
GO


CREATE PROCEDURE sp_MulakatPlanla
    @BasvuruID INT,
    @PersonelID INT,
    @Tarih DATETIME
AS
BEGIN
    INSERT INTO Mulakatlar (BasvuruID, PersonelID, TarihSaat)
    VALUES (@BasvuruID, @PersonelID, @Tarih);

    UPDATE Basvurular 
    SET Statu = 'Mülakat Planlandý' 
    WHERE BasvuruID = @BasvuruID;
    
    PRINT 'Mülakat baþarýyla planlandý ve baþvuru statüsü güncellendi.';
END;
GO


CREATE TRIGGER trg_BasvuruKontrol
ON Basvurular
AFTER INSERT
AS
BEGIN
    DECLARE @AdayID INT, @IlanID INT, @Sayi INT;
    
    SELECT @AdayID = AdayID, @IlanID = IlanID FROM inserted;

    SELECT @Sayi = COUNT(*) 
    FROM Basvurular 
    WHERE AdayID = @AdayID 
      AND IlanID = @IlanID 
      AND BasvuruTarihi < GETDATE() 
      AND BasvuruTarihi > DATEADD(month, -6, GETDATE());

    IF @Sayi > 1
    BEGIN
        RAISERROR ('Ayný ilana 6 ay dolmadan tekrar baþvuramazsýnýz!', 16, 1);
        ROLLBACK TRANSACTION; -- Ýþlemi geri al
    END
END;
GO

