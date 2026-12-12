const DATABASE_NAME = 'actlog-local-profile';
const DATABASE_VERSION = 1;
const PHOTO_STORE = 'photos';
const PHOTO_SIZE = 512;
let databasePromise;

function openDatabase() {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('Penyimpanan lokal tidak tersedia di browser ini.'));
  }

  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

      request.onupgradeneeded = () => {
        request.result.createObjectStore(PHOTO_STORE);
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };
      request.onerror = () => reject(request.error || new Error('Gagal membuka penyimpanan foto lokal.'));
      request.onblocked = () => reject(new Error('Penyimpanan foto lokal sedang digunakan tab lain.'));
    }).catch((error) => {
      databasePromise = null;
      throw error;
    });
  }

  return databasePromise;
}

export async function getProfilePhoto(uid) {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const request = database.transaction(PHOTO_STORE, 'readonly').objectStore(PHOTO_STORE).get(uid);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error('Gagal membaca foto profil lokal.'));
  });
}

function writePhotoRequest(uid, action, photo) {
  return openDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction(PHOTO_STORE, 'readwrite');
    const store = transaction.objectStore(PHOTO_STORE);

    if (action === 'put') {
      store.put(photo, uid);
    } else {
      store.delete(uid);
    }

    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error('Gagal menyimpan foto profil lokal.'));
    transaction.onabort = () => reject(transaction.error || new Error('Penyimpanan foto profil lokal dibatalkan.'));
  }));
}

export function saveProfilePhoto(uid, photo) {
  return writePhotoRequest(uid, 'put', photo);
}

export function deleteProfilePhoto(uid) {
  return writePhotoRequest(uid, 'delete');
}

export function createProfilePhotoBlob(image, crop) {
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const context = canvas.getContext('2d');

  if (!context) {
    return Promise.reject(new Error('Browser tidak dapat memproses foto ini.'));
  }

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  context.drawImage(
    image,
    crop.x,
    crop.y,
    crop.size,
    crop.size,
    0,
    0,
    PHOTO_SIZE,
    PHOTO_SIZE
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Browser gagal memproses foto ini.'));
        }
      },
      'image/jpeg',
      0.88
    );
  });
}
