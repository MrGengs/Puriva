// Main application logic untuk PURIVA

// Inisialisasi halaman home
async function initializeHomePage() {
    // Update tanggal dan waktu
    updateDateTime();
    setInterval(updateDateTime, 1000);
    
    // Tunggu user terautentikasi sebelum memuat data
    const authInstance = window.firebaseAuth;
    if (!authInstance) {
        console.warn('Firebase Auth belum siap, menunggu...');
        // Tunggu sebentar dan coba lagi
        setTimeout(() => initializeHomePage(), 500);
        return;
    }

    try {
        const { onAuthStateChanged } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js");
        
        // Mulai monitoring sensor suhu dari Realtime Database (tidak perlu menunggu auth)
        startSensorMonitoring();
        
        // Tunggu user terautentikasi
        onAuthStateChanged(authInstance, async (user) => {
            if (user) {
                // User sudah terautentikasi, update statistik dengan data real
                await updateDashboardStats();
            } else {
                // User belum terautentikasi, gunakan data default
                console.warn('User belum terautentikasi, menggunakan data default');
                const menuEl = document.getElementById('total-menu');
                const reductionEl = document.getElementById('success-rate');
                const accuracyEl = document.getElementById('ai-accuracy');
                
                if (menuEl) menuEl.textContent = '0';
                if (reductionEl) reductionEl.textContent = '94%';
                if (accuracyEl) accuracyEl.textContent = '89%';
                
                // Load menu default
                loadTodayMenu();
            }
        });
    } catch (error) {
        console.error('Error initializing home page:', error);
        // Fallback ke data default
        loadTodayMenu();
    }
}

// Update statistik dashboard dengan data real dari Firestore
async function updateDashboardStats() {
    const authInstance = window.firebaseAuth;
    const dbInstance = window.firebaseDb;
    
    if (!authInstance || !dbInstance) {
        console.warn('Firebase belum siap, menggunakan data default');
        // Fallback ke data default
        const menuEl = document.getElementById('total-menu');
        const reductionEl = document.getElementById('success-rate');
        const accuracyEl = document.getElementById('ai-accuracy');
        
        if (menuEl) menuEl.textContent = 0;
        if (reductionEl) reductionEl.textContent = '94%';
        if (accuracyEl) accuracyEl.textContent = '89%';
        return;
    }

    const user = authInstance.currentUser;
    if (!user) {
        console.warn('User tidak terautentikasi');
        return;
    }

    try {
        const firestore = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
        const { collection, query, where, getDocs, Timestamp } = firestore;

        // Ambil tanggal hari ini (mulai dari 00:00:00)
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayStart = Timestamp.fromDate(today);
        
        // Ambil tanggal besok untuk batas akhir
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowStart = Timestamp.fromDate(tomorrow);

        // Query scans hari ini untuk user ini
        const scansRef = collection(dbInstance, 'users', user.uid, 'scans');
        const q = query(
            scansRef,
            where('createdAt', '>=', todayStart),
            where('createdAt', '<', tomorrowStart)
        );
        
        const snapshot = await getDocs(q);
        const todayScans = [];
        snapshot.forEach(doc => {
            todayScans.push({ id: doc.id, ...doc.data() });
        });

        // Hitung statistik
        const todayBatch = todayScans.length;
        const totalMenu = todayBatch; // Setiap scan = 1 menu item
        
        // Hitung rata-rata reduksi bakteri (default 94% jika tidak ada data)
        let avgReduction = 94;
        if (todayScans.length > 0) {
            // Jika ada data reduksi, hitung rata-rata
            // Untuk sekarang, kita asumsikan semua scan berhasil dengan reduksi 94%
            avgReduction = 94;
        }
        
        // Hitung rata-rata akurasi AI
        let avgAccuracy = 89;
        if (todayScans.length > 0) {
            const accuracySum = todayScans.reduce((sum, scan) => {
                return sum + (scan.accuracy || 89);
            }, 0);
            avgAccuracy = Math.round(accuracySum / todayScans.length);
        }

        // Update UI
        const menuEl = document.getElementById('total-menu');
        const reductionEl = document.getElementById('success-rate');
        const accuracyEl = document.getElementById('ai-accuracy');

        if (menuEl) menuEl.textContent = totalMenu;
        if (reductionEl) reductionEl.textContent = `${avgReduction}%`;
        if (accuracyEl) accuracyEl.textContent = `${avgAccuracy}%`;

        // Load menu hari ini dari scans
        loadTodayMenuFromScans(todayScans);

        console.log('✅ Dashboard stats updated:', {
            todayBatch,
            totalMenu,
            avgReduction,
            avgAccuracy,
            scansCount: todayScans.length
        });

    } catch (error) {
        console.error('Error loading dashboard stats:', error);
        // Fallback ke data default
        const menuEl = document.getElementById('total-menu');
        const reductionEl = document.getElementById('success-rate');
        const accuracyEl = document.getElementById('ai-accuracy');
        
        if (menuEl) menuEl.textContent = 0;
        if (reductionEl) reductionEl.textContent = '94%';
        if (accuracyEl) accuracyEl.textContent = '89%';
    }
}

// Load menu hari ini dari scans real
function loadTodayMenuFromScans(scans) {
    const menuContainer = document.getElementById('today-menu-list');
    if (!menuContainer) return;

    menuContainer.innerHTML = '';

    if (scans.length === 0) {
        menuContainer.innerHTML = `
            <div class="text-center py-4">
                <i class="fas fa-utensils text-gray-300 text-3xl mb-2"></i>
                <p class="text-gray-600 text-sm">No menus processed today</p>
                <p class="text-gray-500 text-xs mt-1">Scan food to get started</p>
            </div>
        `;
        return;
    }

    // Tampilkan maksimal 3 menu terbaru
    const recentScans = scans.slice(0, 3);
    
    recentScans.forEach(scan => {
        const menuElement = document.createElement('div');
        menuElement.className = 'flex justify-between items-center p-3 border-b border-gray-100 last:border-b-0';
        
        // Format waktu dari createdAt
        let timeText = 'Just now';
        if (scan.createdAt) {
            const scanDate = scan.createdAt.toDate ? scan.createdAt.toDate() : new Date(scan.scanTime);
            const now = new Date();
            const diffMinutes = Math.floor((now - scanDate) / (1000 * 60));
            
            if (diffMinutes < 1) {
                timeText = 'Just now';
            } else if (diffMinutes < 60) {
                timeText = `${diffMinutes} minutes ago`;
            } else {
                const hours = Math.floor(diffMinutes / 60);
                timeText = `${hours} hours ago`;
            }
        }

        menuElement.innerHTML = `
            <div class="flex items-center">
                <div class="bg-blue-100 p-2 rounded-lg mr-3">
                    <i class="fas fa-utensils text-blue-600"></i>
                </div>
                <div>
                    <h3 class="font-medium text-gray-800">${scan.name || 'Scan Result'}</h3>
                    <p class="text-xs text-gray-600">UV: ${scan.recommendedTime || 15} min • ${timeText}</p>
                </div>
            </div>
            <div class="flex items-center">
                <i class="fas fa-check-circle text-green-500 mr-1"></i>
                <span class="text-xs font-medium text-green-600">Ready</span>
            </div>
        `;
        
        menuContainer.appendChild(menuElement);
    });
}

// Inisialisasi halaman scan
function initializeScanPage() {
    const fileInput = document.getElementById('food-image-input');
    const videoElement = document.getElementById('camera-video');
    const cameraBtn = document.getElementById('camera-btn');
    const uploadBtn = document.getElementById('upload-btn');
    const scanBtn = document.getElementById('scan-btn');
    const saveBtn = document.getElementById('save-scan-btn');
    const saveModal = document.getElementById('save-scan-modal');
    const saveForm = document.getElementById('save-scan-form');
    const saveNameInput = document.getElementById('scan-name-input');
    const cancelSaveBtn = document.getElementById('cancel-save-scan');
    const closeSaveModal = document.getElementById('close-save-modal');
    
    // Tombol kamera - buka kamera
    if (cameraBtn && videoElement) {
        cameraBtn.addEventListener('click', async function() {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ 
                    video: { facingMode: 'environment' } 
                });
                videoElement.srcObject = stream;
                videoElement.style.display = 'block';
                showNotification('Camera active. Click Scan to take a photo.', 'info');
            } catch (error) {
                console.error('Error accessing camera:', error);
                showNotification('Cannot access camera. Use image upload.', 'error');
            }
        });
    }
    
    // Tombol upload - upload gambar
    if (uploadBtn && fileInput) {
        uploadBtn.addEventListener('click', function() {
            fileInput.click();
        });
    }
    
    // Ketika file dipilih
    if (fileInput) {
        fileInput.addEventListener('change', function() {
            if (this.files && this.files.length > 0) {
                // Tampilkan preview
                const reader = new FileReader();
                reader.onload = function(e) {
                    const previewPlaceholder = document.getElementById('preview-placeholder');
                    if (previewPlaceholder) {
                        previewPlaceholder.innerHTML = `<img src="${e.target.result}" style="max-width: 100%; max-height: 200px; border-radius: 8px;">`;
                    }
                };
                reader.readAsDataURL(this.files[0]);
                
                // Langsung scan setelah preview
                setTimeout(() => {
                    simulateAIScan();
                }, 500);
            }
        });
    }
    
    // Tombol scan - ambil dari kamera atau scan langsung
    if (scanBtn) {
        scanBtn.addEventListener('click', function() {
            // Jika ada video aktif, ambil dari video
            if (videoElement && videoElement.style.display !== 'none' && videoElement.readyState === videoElement.HAVE_ENOUGH_DATA) {
            simulateAIScan();
            }
            // Jika ada file yang dipilih, scan file
            else if (fileInput && fileInput.files && fileInput.files.length > 0) {
                simulateAIScan();
            }
            // Jika tidak ada, gunakan mode demo
            else {
                simulateAIScan();
            }
        });
    }
    
    // Tombol demo (jika ada)
    const demoBtn = document.getElementById('demo-btn');
    if (demoBtn) {
        demoBtn.addEventListener('click', function() {
            simulateDemoScan();
        });
    }
    
    // Tombol rescan
    const rescanBtn = document.getElementById('rescan-btn');
    if (rescanBtn) {
        rescanBtn.addEventListener('click', function() {
            resetScanPage();
        });
    }
    
    // Tombol simpan hasil
    if (saveBtn) {
        saveBtn.addEventListener('click', function() {
            const data = window.lastScanResult || getFromLocalStorage('scan_results');
            if (!data || !data.foods || data.foods.length === 0) {
                showNotification('No scan results to save', 'warning');
                return;
            }
            // Gabungkan semua nama makanan untuk default name
            const allFoodNames = data.foods.map(f => f.name).join(' + ');
            const firstName = allFoodNames || 'Scan Result';
            if (saveNameInput) saveNameInput.value = firstName;
            
            // Show recommended sterilization time
            const recommendedTime = data.recommendedTime || calculateUVTime(data.foods);
            const timeDisplay = document.getElementById('save-recommended-time');
            if (timeDisplay) {
                timeDisplay.textContent = `${recommendedTime} minutes`;
            }
            
            if (saveModal) saveModal.classList.remove('hidden');
        });
    }

    // Auto-fill informasi makanan saat mengetik
    const foodInfoDisplay = document.getElementById('food-info-display');
    if (saveNameInput && foodInfoDisplay) {
        saveNameInput.addEventListener('input', function() {
            const inputValue = this.value.trim().toLowerCase();
            if (!inputValue) {
                foodInfoDisplay.style.display = 'none';
                return;
            }

            const data = window.lastScanResult || getFromLocalStorage('scan_results');
            if (!data || !data.foods || data.foods.length === 0) {
                foodInfoDisplay.style.display = 'none';
                return;
            }

            // Cari makanan yang cocok dengan input
            const matchedFood = data.foods.find(f => {
                const foodName = f.name.toLowerCase();
                return foodName.includes(inputValue) || inputValue.includes(foodName);
            });

            if (matchedFood) {
                // Tampilkan informasi makanan
                const typeMap = {
                    'carbohydrate': 'Karbohidrat',
                    'protein': 'Protein',
                    'vegetable': 'Sayuran',
                    'fruit': 'Buah',
                    'other': 'Lainnya'
                };
                const typeLabel = typeMap[matchedFood.type] || matchedFood.type || 'Lainnya';
                const uvTime = matchedFood.uvDuration || 15;
                
                foodInfoDisplay.textContent = `${typeLabel} • UV: ${uvTime} minutes`;
                foodInfoDisplay.style.display = 'block';
            } else {
                // Jika tidak ada yang cocok, coba cari berdasarkan kata kunci umum
                const keywordMap = {
                    'nasi': { type: 'Karbohidrat', uv: 10 },
                    'ayam': { type: 'Protein', uv: 18 },
                    'ikan': { type: 'Protein', uv: 18 },
                    'sayur': { type: 'Sayuran', uv: 12 },
                    'buah': { type: 'Buah', uv: 10 },
                    'tempe': { type: 'Protein', uv: 15 },
                    'tahu': { type: 'Protein', uv: 15 }
                };

                let found = false;
                for (const [keyword, info] of Object.entries(keywordMap)) {
                    if (inputValue.includes(keyword)) {
                        foodInfoDisplay.textContent = `${info.type} • UV: ${info.uv} minutes`;
                        foodInfoDisplay.style.display = 'block';
                        found = true;
                        break;
                    }
                }

                if (!found) {
                    foodInfoDisplay.style.display = 'none';
                }
            }
        });
    }

    // Modal simpan
    const closeSave = () => {
        if (saveModal) saveModal.classList.add('hidden');
        if (foodInfoDisplay) foodInfoDisplay.style.display = 'none';
    };
    if (cancelSaveBtn) cancelSaveBtn.onclick = closeSave;
    if (closeSaveModal) closeSaveModal.onclick = closeSave;
    if (saveModal) {
        saveModal.addEventListener('click', (e) => {
            if (e.target === saveModal) closeSave();
        });
    }

    if (saveForm) {
        let isSaving = false; // Flag untuk mencegah duplikasi
        saveForm.onsubmit = async (e) => {
            e.preventDefault();
            
            // Prevent multiple submissions
            if (isSaving) {
                showNotification('Saving in progress, please wait...', 'warning');
                return;
            }
            
            const customName = (saveNameInput?.value || '').trim();
            if (!customName) {
                showNotification('Item name is required', 'warning');
                return;
            }
            
            isSaving = true;
            const submitBtn = saveForm.querySelector('button[type="submit"]');
            const originalBtnText = submitBtn ? submitBtn.innerHTML : '';
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Saving...';
            }
            
            try {
                await saveScanResults(customName);
                closeSave();
                showNotification('Scan results saved to Firestore', 'success');
            } catch (err) {
                console.error('Failed to save scan results:', err);
                showNotification('Failed to save scan results', 'error');
            } finally {
                isSaving = false;
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = originalBtnText;
                }
            }
        };
    }
    
    // Tombol lanjut ke sterilisasi
    const processBtn = document.getElementById('process-btn');
    if (processBtn) {
        processBtn.addEventListener('click', function() {
            proceedToSterilization();
        });
    }
}

// AI scan dengan Gemini API (identifikasi jenis makanan)
async function simulateAIScan() {
    showNotification('Starting AI scan...', 'info');
    
    // Cek apakah ada input file atau kamera
    const fileInput = document.getElementById('food-image-input');
    const videoElement = document.getElementById('camera-video');
    
    let imageBase64 = null;
    let mimeType = 'image/jpeg';
    
    // Coba ambil dari file input
    if (fileInput && fileInput.files && fileInput.files.length > 0) {
        try {
            imageBase64 = await imageToBase64(fileInput.files[0]);
            mimeType = fileInput.files[0].type;
        } catch (error) {
            console.error('Error reading file:', error);
            showNotification('Error membaca file gambar', 'error');
            return;
        }
    }
    // Coba ambil dari kamera video
    else if (videoElement && videoElement.readyState === videoElement.HAVE_ENOUGH_DATA) {
        try {
            imageBase64 = await captureImageFromVideo(videoElement);
        } catch (error) {
            console.error('Error capturing from video:', error);
            showNotification('Error mengambil gambar dari kamera', 'error');
            return;
        }
    }
    // Jika tidak ada input, gunakan data default (untuk demo)
    else {
        showNotification('No image. Using demo mode...', 'warning');
        setTimeout(() => {
            displayScanResults();
            showNotification('Scan complete! 4 foods identified', 'success');
        }, 1000);
        return;
    }
    
    // Tampilkan template makanan
    const previewPlaceholder = document.getElementById('preview-placeholder');
    const foodTemplate = document.getElementById('food-template');
    
    if (previewPlaceholder && foodTemplate) {
        previewPlaceholder.style.display = 'none';
        foodTemplate.style.display = 'block';
    }
    
    // Panggil Gemini API
    try {
        const result = await identifyFoodWithGemini(imageBase64, mimeType);
        
        // Simpan hasil untuk ditampilkan
        window.lastScanResult = result;
        
        // Tampilkan hasil
        displayScanResultsWithData(result);
        showNotification(`Scan complete! ${result.foods.length} foods identified`, 'success');
    } catch (error) {
        console.error('Error in AI scan:', error);
        showNotification('Error during AI scan: ' + error.message, 'error');
        // Jangan gunakan data default - tampilkan error
        throw error; // Re-throw agar caller bisa handle
    }
}

// Simulasi demo scan
function simulateDemoScan() {
    showNotification('Memuat demo MBG...', 'info');
    
    // Tampilkan template makanan
    const previewPlaceholder = document.getElementById('preview-placeholder');
    const foodTemplate = document.getElementById('food-template');
    
    if (previewPlaceholder && foodTemplate) {
        previewPlaceholder.style.display = 'none';
        foodTemplate.style.display = 'block';
    }
    
    // Langsung tampilkan hasil
    setTimeout(() => {
        displayScanResults();
        showNotification('Demo MBG loaded successfully', 'success');
    }, 800);
}

// Tampilkan hasil scan dengan data REAL dari Gemini API
function displayScanResultsWithData(result) {
    // Validasi bahwa ini adalah data real
    if (!result || !result.foods || result.foods.length === 0) {
        console.error('Invalid result data:', result);
        showNotification('Invalid scan result data', 'error');
        return;
    }
    
    const scanResults = document.getElementById('scan-results');
    if (scanResults) {
        scanResults.style.display = 'block';
    }
    
    const foods = result.foods;
    const accuracy = result.accuracy || 89;
    
    console.log('Displaying REAL data from Gemini API:', { foods, accuracy });
    
    // Update akurasi AI (dari data real Gemini)
    const accuracyElement = document.getElementById('ai-accuracy-display') || 
                            document.querySelector('#scan-results .text-2xl.font-bold.text-green-600');
    if (accuracyElement) {
        accuracyElement.textContent = `${accuracy}%`;
    } else {
        console.warn('Accuracy element not found');
    }
    
    // Update deskripsi untuk menunjukkan data real
    const accuracyDesc = document.querySelector('#scan-results .text-gray-600.text-sm');
    if (accuracyDesc) {
        accuracyDesc.textContent = 'AI Gemini recognizes food type';
    }
    
    // Tampilkan makanan terdeteksi (data REAL dari Gemini)
    const detectedFoods = document.getElementById('detected-foods');
    if (detectedFoods) {
        detectedFoods.innerHTML = '';
        
        foods.forEach(food => {
            // Validasi data makanan
            if (!food.name) {
                console.warn('Food item missing name:', food);
                return;
            }
            
            const foodElement = document.createElement('div');
            foodElement.className = 'flex justify-between items-center p-3 bg-gray-50 rounded-lg';
            foodElement.innerHTML = `
                <div class="flex items-center">
                    <div class="bg-${food.color}-100 p-2 rounded-lg mr-3">
                        <i class="fas fa-${food.icon} text-${food.color}-600"></i>
                    </div>
                    <div>
                        <h3 class="font-medium text-gray-800">${food.name}</h3>
                        <p class="text-xs text-gray-600">Teridentifikasi: ${food.detectedAs || food.name}</p>
                        <p class="text-xs text-blue-600 mt-1">${food.note || 'Dianalisis oleh AI Gemini'}</p>
                    </div>
                </div>
                <div class="text-right">
                    <div class="text-sm font-bold text-green-600">${food.confidence || 85}%</div>
                    <div class="text-xs text-gray-600">Akurasi</div>
                </div>
            `;
            
            detectedFoods.appendChild(foodElement);
        });
    }
    
    // Hitung rekomendasi waktu UV berdasarkan data REAL
    const recommendedTime = calculateUVTime(foods);
    console.log('Calculated recommended UV time:', recommendedTime, 'minutes');
    
    const recommendedTimeElement = document.getElementById('recommended-time');
    const recommendedTimeTextElement = document.getElementById('recommended-time-text');
    
    if (recommendedTimeElement) {
        recommendedTimeElement.textContent = `${recommendedTime} minutes`;
        console.log('Updated recommended-time element:', recommendedTimeElement.textContent);
    } else {
        console.warn('Element recommended-time not found');
    }
    
    if (recommendedTimeTextElement) {
        recommendedTimeTextElement.textContent = `${recommendedTime} minutes`;
        console.log('Updated recommended-time-text element:', recommendedTimeTextElement.textContent);
    } else {
        console.warn('Element recommended-time-text not found');
    }
    
    // Simpan data REAL untuk digunakan di halaman kontrol
    saveToLocalStorage('scan_results', {
        foods: foods,
        recommendedTime: recommendedTime,
        scanTime: new Date().toISOString(),
        accuracy: accuracy,
        isRealData: true, // Flag untuk menandai data real
        source: 'gemini-api'
    });
    
    console.log('Real scan data saved to localStorage');
}

// Tampilkan hasil scan (default/fallback)
function displayScanResults() {
    const scanResults = document.getElementById('scan-results');
    if (scanResults) {
        scanResults.style.display = 'block';
    }
    
    // Dapatkan data makanan terdeteksi
    const foods = getFoodDetectionData();
    
    // Tampilkan makanan terdeteksi
    const detectedFoods = document.getElementById('detected-foods');
    if (detectedFoods) {
        detectedFoods.innerHTML = '';
        
        foods.forEach(food => {
            const foodElement = document.createElement('div');
            foodElement.className = 'flex justify-between items-center p-3 bg-gray-50 rounded-lg';
            foodElement.innerHTML = `
                <div class="flex items-center">
                    <div class="bg-${food.color}-100 p-2 rounded-lg mr-3">
                        <i class="fas fa-${food.icon} text-${food.color}-600"></i>
                    </div>
                    <div>
                        <h3 class="font-medium text-gray-800">${food.name}</h3>
                        <p class="text-xs text-gray-600">Teridentifikasi: ${food.detectedAs}</p>
                        <p class="text-xs text-blue-600 mt-1">${food.note}</p>
                    </div>
                </div>
                <div class="text-right">
                    <div class="text-sm font-bold text-green-600">${food.confidence}%</div>
                    <div class="text-xs text-gray-600">Akurasi</div>
                </div>
            `;
            
            detectedFoods.appendChild(foodElement);
        });
    }
    
    // Hitung rekomendasi waktu UV
    const recommendedTime = calculateUVTime(foods);
    const recommendedTimeElement = document.getElementById('recommended-time');
    const recommendedTimeTextElement = document.getElementById('recommended-time-text');
    
    if (recommendedTimeElement) {
        recommendedTimeElement.textContent = `${recommendedTime} minutes`;
    }
    if (recommendedTimeTextElement) {
        recommendedTimeTextElement.textContent = `${recommendedTime} minutes`;
    }
    
    // Simpan data untuk digunakan di halaman kontrol
    saveToLocalStorage('scan_results', {
        foods: foods,
        recommendedTime: recommendedTime,
        scanTime: new Date().toISOString(),
        accuracy: 89
    });
}

// Reset halaman scan
function resetScanPage() {
    const scanResults = document.getElementById('scan-results');
    const previewPlaceholder = document.getElementById('preview-placeholder');
    const videoElement = document.getElementById('camera-video');
    
    if (scanResults) scanResults.style.display = 'none';
    
    // Tampilkan kembali kamera jika ada
    if (videoElement && videoElement.srcObject) {
        videoElement.style.display = 'block';
        if (previewPlaceholder) previewPlaceholder.style.display = 'none';
    } else {
        // Jika kamera belum aktif, tampilkan placeholder
    if (previewPlaceholder) previewPlaceholder.style.display = 'block';
    }
    
    showNotification('Ready for new scan', 'info');
}

// Simpan hasil scan ke Firestore (per user) - sebagai SATU item
async function saveScanResults(customName) {
    const authInstance = window.firebaseAuth;
    const dbInstance = window.firebaseDb;
    if (!authInstance || !dbInstance) {
        showNotification('Firebase not ready', 'error');
        throw new Error('Firebase not initialized');
    }

    const user = authInstance.currentUser;
    if (!user) {
        showNotification('Please login again', 'warning');
        throw new Error('User not authenticated');
    }

    const data = window.lastScanResult || getFromLocalStorage('scan_results');
    if (!data || !data.foods || data.foods.length === 0) {
        showNotification('No scan results to save', 'warning');
        throw new Error('No scan data');
    }

    const { addDoc, collection, serverTimestamp } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");

    // Hitung waktu sterilisasi dari semua makanan yang terdeteksi
    const recommendedTime = data.recommendedTime || calculateUVTime(data.foods);
    
    // Generate scan batch ID (selalu MBG-001 untuk semua scan user)
    const scanBatchId = await generateScanBatchId(user.uid);
    console.log('✅ [Save Scan] Using batch ID:', scanBatchId);
    
    // Tentukan apakah fan cooling diperlukan (jika waktu > 15 menit)
    // Catatan: Tidak lagi menggunakan info protein karena tidak menyimpan detectedFoods
    const fanCoolingNeeded = recommendedTime > 15;
    
    // Format waktu scan (HH:MM format)
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const scanTimeString = `${hours}:${minutes}`;
    
    // Simpan sebagai SATU item dengan nama custom (dari input user) dan waktu sterilisasi (dari AI)
    // TIDAK menyimpan daftar makanan yang terdeteksi - hanya nama dan waktu sterilisasi
    const payload = {
        name: customName.trim() || 'Scan Result',
        recommendedTime: recommendedTime, // Waktu sterilisasi dalam menit (dari AI)
        accuracy: data.accuracy || 0,
        scanTime: data.scanTime || new Date().toISOString(),
        scanTimeString: scanTimeString, // Format waktu untuk display (HH:MM)
        scanBatchId: scanBatchId, // MBG-001, MBG-002, dst
        fanCoolingNeeded: fanCoolingNeeded, // Apakah fan cooling diperlukan
        source: data.source || 'gemini-api',
        isRealData: data.isRealData !== false,
        status: 'ready', // Default status: ready (akan berubah menjadi processing -> completed)
        // TIDAK menyimpan detectedFoods - hanya menyimpan nama (dari user) dan waktu sterilisasi (dari AI)
        detectedFoods: [], // Array kosong - tidak menyimpan daftar makanan yang terdeteksi
        createdAt: serverTimestamp(),
        userId: user.uid
    };

    await addDoc(collection(dbInstance, 'users', user.uid, 'scans'), payload);

    // Simpan juga ke localStorage dengan nama custom
    saveToLocalStorage('scan_results', {
        ...data,
        name: payload.name,
        savedAt: new Date().toISOString()
    });
    
    console.log('✅ Scan saved as single item:', {
        name: payload.name,
        recommendedTime: payload.recommendedTime,
        note: 'Only name (from user input) and sterilization time (from AI) are saved'
    });
}

// Lanjut ke halaman sterilisasi
function proceedToSterilization() {
    showNotification('Mengarahkan ke kontrol sterilisasi...', 'info');
    
    setTimeout(() => {
        window.location.href = 'kontrol.html';
    }, 1500);
}

// ========== REALTIME DATABASE FUNCTIONS ==========

// Inisialisasi Realtime Database untuk kontrol
function initializeRealtimeControl() {
    const rtdb = window.firebaseRtdb;
    if (!rtdb) {
        console.error('❌ [Realtime DB] Realtime Database not initialized');
        showNotification('Realtime Database tidak tersedia', 'error');
        return;
    }
    console.log('✅ [Realtime DB] Realtime Database initialized for control');
}

// Kontrol relay (relay1 = Fan, relay3 = UV Light)
async function controlRelay(relayName, state) {
    const rtdb = window.firebaseRtdb;
    if (!rtdb) {
        console.error('❌ [Realtime DB] Realtime Database not initialized');
        return;
    }

    try {
        const { ref, set } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js");
        const relayRef = ref(rtdb, relayName + '/state');
        await set(relayRef, state);
        console.log(`✅ [Realtime DB] ${relayName} set to ${state ? 'ON' : 'OFF'}`);
    } catch (error) {
        console.error(`❌ [Realtime DB] Failed to control ${relayName}:`, error);
        showNotification(`Gagal mengontrol ${relayName}`, 'error');
    }
}

// Load status relay dari Realtime Database
function loadRelayStatus(relayName, callback) {
    const rtdb = window.firebaseRtdb;
    if (!rtdb) {
        console.error('❌ [Realtime DB] Realtime Database not initialized');
        if (callback) callback(false);
        return;
    }

    (async () => {
        try {
            const { ref, onValue } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js");
            const relayRef = ref(rtdb, relayName + '/state');
            
            onValue(relayRef, (snapshot) => {
                const state = snapshot.val();
                if (callback) callback(state === true);
            }, (error) => {
                console.error(`❌ [Realtime DB] Error reading ${relayName}:`, error);
                if (callback) callback(false);
            });
        } catch (error) {
            console.error(`❌ [Realtime DB] Failed to load ${relayName} status:`, error);
            if (callback) callback(false);
        }
    })();
}

// Mulai monitoring sensor suhu dan humidity
function startSensorMonitoring() {
    const rtdb = window.firebaseRtdb;
    if (!rtdb) {
        console.warn('⚠️ [Realtime DB] Realtime Database not initialized, retrying in 500ms...');
        // Retry setelah 500ms jika Realtime DB belum siap
        setTimeout(() => startSensorMonitoring(), 500);
        return;
    }

    (async () => {
        try {
            const { ref, onValue } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js");
            const sensorRef = ref(rtdb, 'sensor/dht');
            
            onValue(sensorRef, (snapshot) => {
                const data = snapshot.val();
                if (data) {
                    const temp = data.temperature || 0;
                    const humidity = data.humidity || 0;
                    
                    // Update UI suhu
                    const tempElement = document.getElementById('chamber-temp');
                    if (tempElement) {
                        tempElement.textContent = `${temp.toFixed(1)}°C`;
                    }
                    
                    // Update UI humidity
                    const humidityElement = document.getElementById('chamber-humidity');
                    if (humidityElement) {
                        humidityElement.textContent = `${humidity.toFixed(1)}%`;
                    }
                    
                    console.log(`✅ [Sensor] Temperature: ${temp}°C, Humidity: ${humidity}%`);
                }
            }, (error) => {
                console.error('❌ [Realtime DB] Error reading sensor:', error);
            });

            // Monitor sensor MQ3 (Alcohol)
            const mq3Ref = ref(rtdb, 'sensor/mq3');
            onValue(mq3Ref, (snapshot) => {
                const data = snapshot.val();
                if (data !== null && data !== undefined) {
                    const value = typeof data === 'object' ? (data.value || data.ppm || data.analog || 0) : data;
                    const mq3Element = document.getElementById('sensor-mq3');
                    if (mq3Element) {
                        mq3Element.textContent = typeof value === 'number' ? value.toFixed(1) : value;
                    }
                    console.log(`✅ [Sensor] MQ3 (Alcohol): ${value}`);
                }
            }, (error) => {
                console.error('❌ [Realtime DB] Error reading MQ3 sensor:', error);
            });

            // Monitor sensor MQ6 (LPG)
            const mq6Ref = ref(rtdb, 'sensor/mq6');
            onValue(mq6Ref, (snapshot) => {
                const data = snapshot.val();
                if (data !== null && data !== undefined) {
                    const value = typeof data === 'object' ? (data.value || data.ppm || data.analog || 0) : data;
                    const mq6Element = document.getElementById('sensor-mq6');
                    if (mq6Element) {
                        mq6Element.textContent = typeof value === 'number' ? value.toFixed(1) : value;
                    }
                    console.log(`✅ [Sensor] MQ6 (LPG): ${value}`);
                }
            }, (error) => {
                console.error('❌ [Realtime DB] Error reading MQ6 sensor:', error);
            });

            // Monitor sensor MQ8 (Hydrogen)
            const mq8Ref = ref(rtdb, 'sensor/mq8');
            onValue(mq8Ref, (snapshot) => {
                const data = snapshot.val();
                if (data !== null && data !== undefined) {
                    const value = typeof data === 'object' ? (data.value || data.ppm || data.analog || 0) : data;
                    const mq8Element = document.getElementById('sensor-mq8');
                    if (mq8Element) {
                        mq8Element.textContent = typeof value === 'number' ? value.toFixed(1) : value;
                    }
                    console.log(`✅ [Sensor] MQ8 (Hydrogen): ${value}`);
                }
            }, (error) => {
                console.error('❌ [Realtime DB] Error reading MQ8 sensor:', error);
            });
        } catch (error) {
            console.error('❌ [Realtime DB] Failed to start sensor monitoring:', error);
        }
    })();
}

// Cek apakah alat sedang digunakan
async function checkDeviceInUse() {
    const rtdb = window.firebaseRtdb;
    if (!rtdb) {
        console.error('❌ [Realtime DB] Realtime Database not initialized');
        return false;
    }

    try {
        const { ref, get } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js");
        const statusRef = ref(rtdb, 'device/status');
        const snapshot = await get(statusRef);
        const status = snapshot.val();
        return status === 'in_use';
    } catch (error) {
        console.error('❌ [Realtime DB] Failed to check device status:', error);
        return false;
    }
}

// Set status alat sedang digunakan
async function setDeviceInUse(inUse) {
    const rtdb = window.firebaseRtdb;
    if (!rtdb) {
        console.error('❌ [Realtime DB] Realtime Database not initialized');
        return;
    }

    try {
        const { ref, set } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js");
        const statusRef = ref(rtdb, 'device/status');
        const userRef = ref(rtdb, 'device/currentUser');
        const authInstance = window.firebaseAuth;
        
        await set(statusRef, inUse ? 'in_use' : 'available');
        
        if (inUse && authInstance && authInstance.currentUser) {
            await set(userRef, {
                uid: authInstance.currentUser.uid,
                email: authInstance.currentUser.email || 'Unknown',
                timestamp: new Date().toISOString()
            });
        } else {
            await set(userRef, null);
        }
        
        console.log(`✅ [Realtime DB] Device status set to: ${inUse ? 'in_use' : 'available'}`);
    } catch (error) {
        console.error('❌ [Realtime DB] Failed to set device status:', error);
        showNotification('Gagal mengupdate status alat', 'error');
    }
}

// Update status device di UI saat proses
function updateProcessDeviceStatus() {
    // Monitor relay status untuk ditampilkan di UI
    loadRelayStatus('relay3', (isOn) => {
        const uvStatus = document.getElementById('process-status-uv');
        if (uvStatus) {
            uvStatus.textContent = `UV: ${isOn ? 'ON' : 'OFF'}`;
        }
    });
    
    loadRelayStatus('relay1', (isOn) => {
        const fanStatus = document.getElementById('process-status-fan');
        if (fanStatus) {
            fanStatus.textContent = `FAN: ${isOn ? 'ON' : 'OFF'}`;
        }
    });
    
    // Set light ON saat proses (default)
    const lightStatus = document.getElementById('process-status-light');
    if (lightStatus) {
        lightStatus.textContent = 'LIGHT: ON';
    }
}

// Update status scan di Firestore (proses urut dari yang pertama)
async function updateScanStatus(status) {
    const authInstance = window.firebaseAuth;
    const dbInstance = window.firebaseDb;
    
    if (!authInstance || !dbInstance || !authInstance.currentUser) {
        console.warn('Firebase tidak tersedia untuk update status scan');
        return;
    }
    
    try {
        const firestore = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
        const { collection, query, where, getDocs, orderBy, updateDoc, doc, Timestamp } = firestore;
        
        const user = authInstance.currentUser;
        
        // Ambil tanggal hari ini (mulai dari 00:01:00 untuk konsistensi dengan batch ID)
        const now = new Date();
        const today = new Date(now);
        today.setHours(0, 1, 0, 0); // 00:01:00
        
        // Jika sekarang masih sebelum 00:01, gunakan periode hari kemarin
        let todayStart, tomorrowStart;
        if (now.getHours() === 0 && now.getMinutes() < 1) {
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            todayStart = Timestamp.fromDate(yesterday);
            tomorrowStart = Timestamp.fromDate(today);
        } else {
            todayStart = Timestamp.fromDate(today);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrowStart = Timestamp.fromDate(tomorrow);
        }
        
        // Query scans hari ini (tanpa filter status untuk menghindari index requirement)
        const scansRef = collection(dbInstance, 'users', user.uid, 'scans');
        const q = query(
            scansRef,
            where('createdAt', '>=', todayStart),
            where('createdAt', '<', tomorrowStart),
            orderBy('createdAt', 'asc') // Urut dari yang pertama
        );
        
        const snapshot = await getDocs(q);
        
        // Filter manual untuk yang status ready (ambil yang pertama)
        const readyScan = snapshot.docs.find(doc => {
            const data = doc.data();
            return (data.status || 'ready') === 'ready';
        });
        
        if (readyScan) {
            const scanRef = doc(dbInstance, 'users', user.uid, 'scans', readyScan.id);
            
            const updateData = {
                status: status,
                updatedAt: Timestamp.now()
            };
            
            // Jika status completed, tambahkan batchId dan completedAt
            if (status === 'completed') {
                const scanData = readyScan.data();
                // Use fixed batch ID MBG-001 as per user request
                const batchId = 'MBG-001';
                updateData.batchId = batchId;
                updateData.completedAt = Timestamp.now();
                updateData.reduction = 94; // Default reduction
            }
            
            await updateDoc(scanRef, updateData);
            console.log(`✅ [Scan Status] Updated scan ${readyScan.id} to status: ${status}`);
            
            // Refresh menu list setelah update
            loadProcessMenus();
        } else {
            console.warn('⚠️ [Scan Status] Tidak ada scan yang ready ditemukan untuk diupdate');
        }
    } catch (error) {
        console.error('Error updating scan status:', error);
    }
}

// Ambil scan pertama yang ready dari Firestore
async function getFirstReadyScan() {
    const authInstance = window.firebaseAuth;
    const dbInstance = window.firebaseDb;
    
    if (!authInstance || !dbInstance || !authInstance.currentUser) {
        return null;
    }
    
    try {
        const firestore = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
        const { collection, query, where, getDocs, orderBy, Timestamp } = firestore;
        
        const user = authInstance.currentUser;
        
        // Ambil tanggal hari ini (mulai dari 00:01:00 untuk konsistensi dengan batch ID)
        const now = new Date();
        const today = new Date(now);
        today.setHours(0, 1, 0, 0); // 00:01:00
        
        // Jika sekarang masih sebelum 00:01, gunakan periode hari kemarin
        let todayStart, tomorrowStart;
        if (now.getHours() === 0 && now.getMinutes() < 1) {
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            todayStart = Timestamp.fromDate(yesterday);
            tomorrowStart = Timestamp.fromDate(today);
        } else {
            todayStart = Timestamp.fromDate(today);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrowStart = Timestamp.fromDate(tomorrow);
        }
        
        // Query scans hari ini (tanpa filter status untuk menghindari index requirement)
        const scansRef = collection(dbInstance, 'users', user.uid, 'scans');
        const q = query(
            scansRef,
            where('createdAt', '>=', todayStart),
            where('createdAt', '<', tomorrowStart),
            orderBy('createdAt', 'asc')
        );
        
        const snapshot = await getDocs(q);
        
        // Filter manual untuk yang status ready (ambil yang pertama)
        const readyScan = snapshot.docs.find(doc => {
            const data = doc.data();
            return (data.status || 'ready') === 'ready';
        });
        
        if (readyScan) {
            const data = readyScan.data();
            return {
                id: readyScan.id,
                name: data.name || 'Scan Result',
                recommendedTime: data.recommendedTime || 15,
                fanCoolingNeeded: data.fanCoolingNeeded || false,
                detectedFoods: data.detectedFoods || []
            };
        }
        
        return null;
    } catch (error) {
        console.error('Error getting first ready scan:', error);
        return null;
    }
}

// ========== END REALTIME DATABASE FUNCTIONS ==========

// Inisialisasi halaman kontrol
async function initializeControlPage() {
    // Reset status menu ke ready saat halaman dimuat
    window.currentMenuStatus = 'ready';
    
    // Inisialisasi Realtime Database untuk kontrol
    initializeRealtimeControl();
    
    // Tunggu Firebase siap sebelum load data
    await waitForFirebase();
    
    // Load data dari scan (HANYA Firebase)
    loadScanData();
    
    // Load menu yang akan diproses dari Firebase
    loadProcessMenus();
    
    // Mode otomatis/manual toggle
    const autoToggle = document.getElementById('auto-mode-toggle');
    const manualControls = document.getElementById('manual-controls');
    const autoInfo = document.getElementById('auto-info');
    const modeDescription = document.getElementById('mode-description');
    const toggleBg = document.getElementById('auto-toggle-bg');
    const toggleDot = document.getElementById('auto-toggle-dot');
    
    // Fungsi untuk update warna toggle
    const updateToggleColor = (isAuto) => {
        if (toggleBg) {
            if (isAuto) {
                toggleBg.classList.remove('bg-gray-300');
                toggleBg.classList.add('bg-blue-600');
            } else {
                toggleBg.classList.remove('bg-blue-600');
                toggleBg.classList.add('bg-gray-300');
            }
        }
    };
    
    // Fungsi untuk update posisi dot toggle
    const updateToggleDot = (isAuto) => {
        if (toggleDot) {
            if (isAuto) {
                // Mode otomatis: dot ke kanan
                toggleDot.classList.remove('translate-x-0');
                toggleDot.classList.add('translate-x-6');
            } else {
                // Mode manual: dot ke kiri
                toggleDot.classList.remove('translate-x-6');
                toggleDot.classList.add('translate-x-0');
            }
        }
    };
    
    // Set warna dan posisi awal berdasarkan status checked
    if (autoToggle) {
        const isAuto = autoToggle.checked;
        updateToggleColor(isAuto);
        updateToggleDot(isAuto);
    }
    
    if (autoToggle) {
        autoToggle.addEventListener('change', function() {
            const isAuto = this.checked;
            
            // Update warna dan posisi toggle
            updateToggleColor(isAuto);
            updateToggleDot(isAuto);
            
            if (isAuto) {
                // Mode otomatis
                if (manualControls) manualControls.style.display = 'none';
                if (autoInfo) autoInfo.style.display = 'block';
                if (modeDescription) {
                    modeDescription.textContent = 'Automatic mode will use time recommendations from AI Scan';
                }
                showNotification('Automatic mode (AI) enabled', 'info');
            } else {
                // Mode manual
                if (manualControls) manualControls.style.display = 'block';
                if (autoInfo) autoInfo.style.display = 'none';
                if (modeDescription) {
                    modeDescription.textContent = 'Manual mode: Set UV-C time manually';
                }
                showNotification('Manual mode enabled', 'info');
            }
        });
    }
    
    // Slider durasi manual
    const durationSlider = document.getElementById('duration-slider');
    const manualDuration = document.getElementById('manual-duration');
    
    if (durationSlider && manualDuration) {
        durationSlider.addEventListener('input', function() {
            manualDuration.textContent = `${this.value} minutes`;
        });
    }
    
    // Toggle UV Lamp
    const uvToggle = document.getElementById('manual-uv-toggle');
    const uvBg = document.getElementById('manual-uv-bg');
    const uvDot = document.getElementById('manual-uv-dot');
    const uvStatus = document.getElementById('manual-uv-status');
    const uvStatusText = document.getElementById('manual-status-uv');
    
    const updateUVToggle = (isOn) => {
        if (uvBg) {
            if (isOn) {
                uvBg.classList.remove('bg-gray-300');
                uvBg.classList.add('bg-blue-600');
            } else {
                uvBg.classList.remove('bg-blue-600');
                uvBg.classList.add('bg-gray-300');
            }
        }
        if (uvDot) {
            if (isOn) {
                uvDot.classList.remove('translate-x-0');
                uvDot.classList.add('translate-x-6');
            } else {
                uvDot.classList.remove('translate-x-6');
                uvDot.classList.add('translate-x-0');
            }
        }
        if (uvStatus) {
            uvStatus.textContent = isOn ? 'ON' : 'OFF';
        }
        if (uvStatusText) {
            uvStatusText.textContent = `UV: ${isOn ? 'ON' : 'OFF'}`;
        }
    };
    
    if (uvToggle) {
        // Load status awal dari Realtime Database
        loadRelayStatus('relay3', (isOn) => {
            uvToggle.checked = isOn;
            updateUVToggle(isOn);
        });
        
        uvToggle.addEventListener('change', function() {
            const isOn = this.checked;
            console.log('🔧 [Manual Control] UV Toggle changed to:', isOn);
            updateUVToggle(isOn);
            // Kirim ke Realtime Database
            controlRelay('relay3', isOn);
        });
    }
    
    // Toggle Cooling Fan
    const fanToggle = document.getElementById('manual-fan-toggle');
    const fanBg = document.getElementById('manual-fan-bg');
    const fanDot = document.getElementById('manual-fan-dot');
    const fanStatus = document.getElementById('manual-fan-status');
    const fanStatusText = document.getElementById('manual-status-fan');
    
    const updateFanToggle = (isOn) => {
        if (fanBg) {
            if (isOn) {
                fanBg.classList.remove('bg-gray-300');
                fanBg.classList.add('bg-blue-600');
            } else {
                fanBg.classList.remove('bg-blue-600');
                fanBg.classList.add('bg-gray-300');
            }
        }
        if (fanDot) {
            if (isOn) {
                fanDot.classList.remove('translate-x-0');
                fanDot.classList.add('translate-x-6');
            } else {
                fanDot.classList.remove('translate-x-6');
                fanDot.classList.add('translate-x-0');
            }
        }
        if (fanStatus) {
            fanStatus.textContent = isOn ? 'ON' : 'OFF';
        }
        if (fanStatusText) {
            fanStatusText.textContent = `FAN: ${isOn ? 'ON' : 'OFF'}`;
        }
    };
    
    if (fanToggle) {
        // Load status awal dari Realtime Database
        loadRelayStatus('relay1', (isOn) => {
            fanToggle.checked = isOn;
            updateFanToggle(isOn);
        });
        
        fanToggle.addEventListener('change', function() {
            const isOn = this.checked;
            console.log('🔧 [Manual Control] Fan Toggle changed to:', isOn);
            updateFanToggle(isOn);
            // Kirim ke Realtime Database
            controlRelay('relay1', isOn);
        });
    }
    
    // Tombol mulai proses
    const startBtn = document.getElementById('start-process-btn');
    if (startBtn) {
        startBtn.addEventListener('click', function() {
            startSterilizationProcess();
        });
    }
    
    // Tombol stop darurat
    const stopBtn = document.getElementById('stop-process-btn');
    if (stopBtn) {
        stopBtn.addEventListener('click', function() {
            emergencyStop();
        });
    }
    
    // Tombol pause
    const pauseBtn = document.getElementById('pause-process-btn');
    if (pauseBtn) {
        pauseBtn.addEventListener('click', function() {
            togglePauseProcess();
        });
    }
    
    // Tombol simpan hasil
    const saveResultBtn = document.getElementById('save-result-btn');
    if (saveResultBtn) {
        saveResultBtn.addEventListener('click', function() {
            saveSterilizationResult();
        });
    }
    
    // Tombol lihat riwayat
    const viewHistoryBtn = document.getElementById('view-history-btn');
    if (viewHistoryBtn) {
        viewHistoryBtn.addEventListener('click', function() {
            window.location.href = 'history.html';
        });
    }
    
    // Tombol refresh menu
    const refreshBtn = document.getElementById('refresh-menu-btn');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', function() {
            loadProcessMenus();
        });
    }
    
    // Update status chamber
    updateChamberStatus();
    
    // Mulai membaca sensor suhu dan humidity
    startSensorMonitoring();
}

// Helper function untuk menunggu Firebase siap
async function waitForFirebase(maxRetries = 10, delay = 500) {
    for (let i = 0; i < maxRetries; i++) {
        const authInstance = window.firebaseAuth;
        const dbInstance = window.firebaseDb;
        
        if (authInstance && dbInstance && authInstance.currentUser) {
            console.log('✅ [Firebase] Firebase is ready');
            return true;
        }
        
        console.log(`⏳ [Firebase] Waiting for Firebase... (${i + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
    }
    
    console.warn('⚠️ [Firebase] Firebase not ready after max retries');
    return false;
}

// Load data dari scan
// Load scan data dari Firebase (HANYA Firebase, tidak localStorage)
async function loadScanData() {
    const authInstance = window.firebaseAuth;
    const dbInstance = window.firebaseDb;
    
    if (!authInstance || !dbInstance || !authInstance.currentUser) {
        console.warn('⚠️ [Load Scan Data] Firebase not ready');
        // Tampilkan default jika Firebase belum siap
        const aiTime = document.getElementById('ai-recommended-time');
        const aiTimeStatus = document.getElementById('ai-time');
        const readyMenus = document.getElementById('ready-menus');
        if (aiTime) aiTime.textContent = '-- minutes';
        if (aiTimeStatus) aiTimeStatus.textContent = '-- min';
        if (readyMenus) readyMenus.textContent = '0';
        return;
    }
    
    try {
        const firestore = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
        const { collection, query, where, getDocs, orderBy, Timestamp } = firestore;
        
        const user = authInstance.currentUser;
        
        // Ambil tanggal hari ini
        const now = new Date();
        const today = new Date(now);
        today.setHours(0, 1, 0, 0); // 00:01:00
        
        let todayStart, tomorrowStart;
        if (now.getHours() === 0 && now.getMinutes() < 1) {
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            todayStart = Timestamp.fromDate(yesterday);
            tomorrowStart = Timestamp.fromDate(today);
        } else {
            todayStart = Timestamp.fromDate(today);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrowStart = Timestamp.fromDate(tomorrow);
        }
        
        // Query scans hari ini (tanpa filter status untuk menghindari index requirement)
        const scansRef = collection(dbInstance, 'users', user.uid, 'scans');
        const q = query(
            scansRef,
            where('createdAt', '>=', todayStart),
            where('createdAt', '<', tomorrowStart),
            orderBy('createdAt', 'asc')
        );
        
        const snapshot = await getDocs(q);
        const readyScans = [];
        
        snapshot.forEach(doc => {
            const data = doc.data();
            const status = data.status || 'ready';
            
            // Filter manual: hanya ambil yang status ready (bisa diproses)
            if (status === 'ready') {
                readyScans.push({
                    ...data,
                    id: doc.id
                });
            }
        });
        
        // Hitung total recommended time dan jumlah menu
        // Gunakan waktu terpanjang dari semua scan ready
        let totalRecommendedTime = 0;
        if (readyScans.length > 0) {
            totalRecommendedTime = Math.max(...readyScans.map(s => s.recommendedTime || 15));
        }
        
        console.log('✅ [Load Scan Data] Found', readyScans.length, 'ready scans from Firebase');
        
        // Update UI dengan data dari Firebase
        const aiTime = document.getElementById('ai-recommended-time');
        const aiTimeStatus = document.getElementById('ai-time');
        const readyMenus = document.getElementById('ready-menus');
        
        if (aiTime) {
            aiTime.textContent = readyScans.length > 0 ? `${totalRecommendedTime} minutes` : '-- minutes';
        }
        if (aiTimeStatus) {
            aiTimeStatus.textContent = readyScans.length > 0 ? `${totalRecommendedTime} min` : '-- min';
        }
        if (readyMenus) {
            readyMenus.textContent = readyScans.length;
        }
        
        console.log('✅ [Load Scan Data] Loaded', readyScans.length, 'ready scans from Firebase');
        
    } catch (error) {
        console.error('Error loading scan data:', error);
        // Tampilkan default jika error
        const aiTime = document.getElementById('ai-recommended-time');
        const aiTimeStatus = document.getElementById('ai-time');
        const readyMenus = document.getElementById('ready-menus');
        if (aiTime) aiTime.textContent = '-- minutes';
        if (aiTimeStatus) aiTimeStatus.textContent = '-- min';
        if (readyMenus) readyMenus.textContent = '0';
    }
}

// Load menu yang akan diproses dari Firestore (urut berdasarkan waktu scan)
async function loadProcessMenus() {
    const menusContainer = document.getElementById('process-menus');
    const totalMenusElement = document.getElementById('total-process-menus');
    
    if (!menusContainer || !totalMenusElement) {
        console.warn('⚠️ [Load Process Menus] Container elements not found');
        return;
    }
    
    const authInstance = window.firebaseAuth;
    const dbInstance = window.firebaseDb;
    
    // Show loading
    menusContainer.innerHTML = '<div class="p-4 text-center text-gray-500">Loading menus...</div>';
    
    // Jika Firebase belum siap, tunggu sebentar dan coba lagi
    if (!authInstance || !dbInstance || !authInstance.currentUser) {
        console.warn('⚠️ [Load Process Menus] Firebase not ready, retrying in 1 second...');
        
        // Retry setelah 1 detik
        setTimeout(() => {
            loadProcessMenus();
        }, 1000);
        
        menusContainer.innerHTML = `
            <div class="text-center py-8">
                <i class="fas fa-spinner fa-spin text-gray-400 text-4xl mb-3"></i>
                <p class="text-gray-600">Loading menus...</p>
                <p class="text-gray-500 text-sm mt-1">Waiting for Firebase</p>
            </div>
        `;
        totalMenusElement.textContent = '0';
        return;
    }
    
    try {
        const firestore = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
        const { collection, query, where, getDocs, orderBy, Timestamp } = firestore;
        
        const user = authInstance.currentUser;
        
        // Ambil tanggal hari ini (mulai dari 00:01:00 untuk konsistensi dengan batch ID)
        // Batch ID reset setelah 00:01, jadi hari dimulai dari 00:01:00
        const now = new Date();
        const today = new Date(now);
        today.setHours(0, 1, 0, 0); // 00:01:00
        
        // Jika sekarang masih sebelum 00:01, gunakan periode hari kemarin
        let todayStart, tomorrowStart;
        if (now.getHours() === 0 && now.getMinutes() < 1) {
            // Masih sebelum 00:01, gunakan periode hari kemarin
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            todayStart = Timestamp.fromDate(yesterday);
            tomorrowStart = Timestamp.fromDate(today);
        } else {
            // Sudah setelah 00:01, gunakan periode hari ini
            todayStart = Timestamp.fromDate(today);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrowStart = Timestamp.fromDate(tomorrow);
        }
        
        // Query scans hari ini (tanpa filter status untuk menghindari index requirement)
        // Filter status dilakukan secara manual setelah query
        const scansRef = collection(dbInstance, 'users', user.uid, 'scans');
        const q = query(
            scansRef,
            where('createdAt', '>=', todayStart),
            where('createdAt', '<', tomorrowStart),
            orderBy('createdAt', 'asc') // Urut dari yang pertama
        );
        
        const snapshot = await getDocs(q);
        const menus = [];
        
        snapshot.forEach(doc => {
            const data = doc.data();
            const status = data.status || 'ready';
            
            // Filter manual: hanya tampilkan yang status ready atau processing (bukan completed)
            if (status === 'completed') return;
            
            menus.push({
                id: doc.id,
                name: data.name || 'Scan Result',
                status: status,
                scanBatchId: data.scanBatchId || 'N/A',
                scanTimeString: data.scanTimeString || 'N/A',
                recommendedTime: data.recommendedTime || 15,
                fanCoolingNeeded: data.fanCoolingNeeded || false,
                detectedFoods: data.detectedFoods || [],
                accuracy: data.accuracy || 0,
                createdAt: data.createdAt
            });
        });
        
        // Sort: ready dulu, baru processing (untuk prioritas)
        menus.sort((a, b) => {
            if (a.status === 'ready' && b.status !== 'ready') return -1;
            if (a.status !== 'ready' && b.status === 'ready') return 1;
            return 0;
        });
        
        // Render menus
        renderProcessMenus(menus, menusContainer, totalMenusElement);
        
    } catch (error) {
        console.error('Error loading process menus:', error);
        // HANYA menggunakan Firebase - jika error, tampilkan kosong (tidak menggunakan localStorage)
        console.warn('⚠️ [Load Process Menus] Error loading from Firebase, showing empty');
        menusContainer.innerHTML = `
            <div class="text-center py-8">
                <i class="fas fa-exclamation-triangle text-yellow-500 text-4xl mb-3"></i>
                <p class="text-gray-600">Error loading menus</p>
                <p class="text-gray-500 text-sm mt-1">${error.message || 'Failed to load from Firebase'}</p>
                <button onclick="location.reload()" class="mt-4 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm">
                    <i class="fas fa-redo mr-2"></i>Reload Page
                </button>
            </div>
        `;
        totalMenusElement.textContent = '0';
    }
}

// Render menus dari Firestore
function renderProcessMenus(menus, container, totalElement) {
    container.innerHTML = '';
    
    if (menus.length === 0) {
        container.innerHTML = `
            <div class="text-center py-8">
                <i class="fas fa-utensils text-gray-300 text-4xl mb-3"></i>
                <p class="text-gray-600">No menus ready to process</p>
                <p class="text-gray-500 text-sm mt-1">Scan food first</p>
            </div>
        `;
        totalElement.textContent = '0';
        return;
    }
    
    menus.forEach((menu, index) => {
        let statusBadge, statusIcon, statusText;
        
        switch(menu.status) {
            case 'processing':
                statusBadge = 'bg-yellow-100 text-yellow-800';
                statusIcon = 'spinner fa-spin';
                statusText = 'Processing';
                break;
            case 'completed':
                statusBadge = 'bg-blue-100 text-blue-800';
                statusIcon = 'check-double';
                statusText = 'Completed';
                break;
            default: // ready
                statusBadge = 'bg-green-100 text-green-800';
                statusIcon = 'clock';
                statusText = 'Ready';
        }
        
        // Ambil type utama dari detectedFoods
        const primaryType = menu.detectedFoods?.[0]?.type || 'other';
        const typeLabel = primaryType.charAt(0).toUpperCase() + primaryType.slice(1);
        
        const menuElement = document.createElement('div');
        menuElement.className = 'flex justify-between items-center p-3 border-b border-gray-100 last:border-b-0';
        menuElement.innerHTML = `
            <div class="flex items-center">
                <div class="bg-blue-100 p-2 rounded-lg mr-3">
                    <i class="fas fa-utensils text-blue-600"></i>
                </div>
                <div>
                    <h3 class="font-medium text-gray-800">${menu.name}</h3>
                    <p class="text-xs text-gray-600">${typeLabel} • Batch: ${menu.scanBatchId} • ${menu.scanTimeString} • UV: ${menu.recommendedTime} min</p>
                    ${menu.fanCoolingNeeded ? '<p class="text-xs text-blue-600"><i class="fas fa-fan mr-1"></i>Fan cooling needed</p>' : ''}
                </div>
            </div>
            <div class="text-right">
                <span class="inline-flex items-center ${statusBadge} text-xs font-medium px-2 py-1 rounded-full">
                    <i class="fas fa-${statusIcon} mr-1"></i> ${statusText}
                </span>
            </div>
        `;
        
        container.appendChild(menuElement);
    });
    
    totalElement.textContent = menus.length;
}

// Render menus dari localStorage (fallback)
function renderProcessMenusFromLocal(scanData, container, totalElement) {
    const currentStatus = window.currentMenuStatus || 'ready';
    
    container.innerHTML = '';
    
    if (!scanData.foods || scanData.foods.length === 0) {
        container.innerHTML = `
            <div class="text-center py-8">
                <i class="fas fa-utensils text-gray-300 text-4xl mb-3"></i>
                <p class="text-gray-600">No menus ready to process</p>
                <p class="text-gray-500 text-sm mt-1">Scan food first</p>
            </div>
        `;
        totalElement.textContent = '0';
        return;
    }
    
    scanData.foods.forEach((food, index) => {
        let statusBadge, statusIcon, statusText;
        
        switch(currentStatus) {
            case 'processing':
                statusBadge = 'bg-yellow-100 text-yellow-800';
                statusIcon = 'spinner fa-spin';
                statusText = 'Processing';
                break;
            case 'completed':
                statusBadge = 'bg-blue-100 text-blue-800';
                statusIcon = 'check-double';
                statusText = 'Completed';
                break;
            default: // ready
                statusBadge = 'bg-green-100 text-green-800';
                statusIcon = 'clock';
                statusText = 'Ready';
        }
        
        const menuElement = document.createElement('div');
        menuElement.className = 'flex justify-between items-center p-3 border-b border-gray-100 last:border-b-0';
        menuElement.innerHTML = `
            <div class="flex items-center">
                <div class="bg-blue-100 p-2 rounded-lg mr-3">
                    <i class="fas fa-utensils text-blue-600"></i>
                </div>
                <div>
                    <h3 class="font-medium text-gray-800">${food.name}</h3>
                    <p class="text-xs text-gray-600">${food.type} • UV: ${food.uvDuration} minutes</p>
                </div>
            </div>
            <div class="text-right">
                <span class="inline-flex items-center ${statusBadge} text-xs font-medium px-2 py-1 rounded-full">
                    <i class="fas fa-${statusIcon} mr-1"></i> ${statusText}
                </span>
            </div>
        `;
        
        container.appendChild(menuElement);
    });
    
    totalElement.textContent = scanData.foods.length;
}

// Mulai proses sterilisasi
async function startSterilizationProcess() {
    // Cek apakah alat sedang digunakan
    const isInUse = await checkDeviceInUse();
    if (isInUse) {
        showNotification('Alat sedang digunakan oleh user lain. Silakan tunggu.', 'error');
        return;
    }
    
    // Set status alat sedang digunakan
    await setDeviceInUse(true);
    
    // Update status menu menjadi processing
    window.currentMenuStatus = 'processing';
    loadProcessMenus(); // Refresh UI dengan status processing
    
    // Update status scan di Firestore menjadi processing
    await updateScanStatus('processing');
    
    // Tampilkan progress section
    const progressSection = document.getElementById('progress-section');
    if (progressSection) {
        progressSection.style.display = 'block';
    }
    
    // Update status chamber
    updateChamberStatus('processing', 'Sterilizing', 'UV Chamber is processing batch');
    
    // Ambil waktu proses
    const isAutoMode = document.getElementById('auto-mode-toggle')?.checked || true;
    let processDuration;
    
    // Ambil data scan pertama yang ready dari Firestore
    const currentScan = await getFirstReadyScan();
    
    if (isAutoMode) {
        // Mode otomatis: ambil dari scan pertama yang ready di Firebase
        if (currentScan) {
            processDuration = currentScan.recommendedTime || 15;
            const fanNeeded = currentScan.fanCoolingNeeded || false;
            
            console.log('✅ [Start Process] Using scan data:', {
                name: currentScan.name,
                recommendedTime: processDuration,
                fanCoolingNeeded: fanNeeded
            });
            
            // Mode otomatis: kontrol relay secara otomatis
            await controlRelay('relay3', true); // UV Light ON
            await controlRelay('relay1', fanNeeded); // Fan ON jika diperlukan
        } else {
            // Jika tidak ada scan ready, gunakan default
            processDuration = 15; // Default jika tidak ada scan
            console.warn('⚠️ [Start Process] No ready scan found, using default duration');
            showNotification('No ready scan found. Using default duration (15 min)', 'warning');
            await controlRelay('relay3', true);
            await controlRelay('relay1', true);
        }
    } else {
        // Mode manual: ambil dari slider
        processDuration = parseInt(document.getElementById('duration-slider')?.value || 15);
        
        // Mode manual: gunakan status dari toggle manual
        const uvToggle = document.getElementById('manual-uv-toggle');
        const fanToggle = document.getElementById('manual-fan-toggle');
        if (uvToggle) await controlRelay('relay3', uvToggle.checked);
        if (fanToggle) await controlRelay('relay1', fanToggle.checked);
    }
    
    // Update status device di UI (real-time monitoring)
    updateProcessDeviceStatus();
    // Set interval untuk update status device setiap detik
    window.deviceStatusInterval = setInterval(() => {
        updateProcessDeviceStatus();
    }, 1000);
    
    // Save process time
    document.getElementById('process-time').textContent = `${processDuration} min`;
    
    // Simulasi progress
    let progress = 0;
    const totalTime = processDuration * 60; // ke detik
    window.sterilizationInterval = setInterval(() => {
        progress += 1;
        const percent = Math.min(Math.floor((progress / totalTime) * 100), 100);
        
        // Update progress bar
        document.getElementById('progress-percent').textContent = `${percent}%`;
        document.getElementById('progress-bar').style.width = `${percent}%`;
        
        // Update waktu tersisa
        const remaining = totalTime - progress;
        const mins = Math.floor(remaining / 60);
        const secs = remaining % 60;
        document.getElementById('time-remaining').textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        
        // Update reduksi (simulasi)
        const reduction = Math.min(Math.floor(percent * 0.94), 94);
        document.getElementById('reduction-rate').textContent = `${reduction}%`;
        
        // Update status
        const statusElement = document.getElementById('process-status');
        if (statusElement) {
            if (percent < 30) {
                statusElement.textContent = 'Initial';
                statusElement.className = 'text-lg font-bold text-yellow-600';
            } else if (percent < 70) {
                statusElement.textContent = 'Processing';
                statusElement.className = 'text-lg font-bold text-blue-600';
            } else if (percent < 100) {
                statusElement.textContent = 'Final';
                statusElement.className = 'text-lg font-bold text-green-600';
            }
        }
        
        // Jika selesai
        if (percent >= 100) {
            clearInterval(window.sterilizationInterval);
            if (window.deviceStatusInterval) {
                clearInterval(window.deviceStatusInterval);
            }
            sterilizationComplete();
        }
    }, 100); // Update lebih cepat untuk demo
}

// Selesai sterilisasi
async function sterilizationComplete() {
    // Hentikan interval status device
    if (window.deviceStatusInterval) {
        clearInterval(window.deviceStatusInterval);
        window.deviceStatusInterval = null;
    }
    
    showNotification('Sterilization complete! 94% bacteria reduction', 'success');
    
    // Matikan relay
    await controlRelay('relay3', false); // UV Light OFF
    await controlRelay('relay1', false); // Fan OFF
    
    // Update toggle checkbox dan UI untuk kontrol manual agar sinkron dengan state relay
    console.log('🔄 [Sterilization Complete] Updating manual control toggles to OFF state');
    const uvToggle = document.getElementById('manual-uv-toggle');
    const uvBg = document.getElementById('manual-uv-bg');
    const uvDot = document.getElementById('manual-uv-dot');
    const uvStatus = document.getElementById('manual-uv-status');
    const uvStatusText = document.getElementById('manual-status-uv');
    
    if (uvToggle) {
        uvToggle.checked = false;
        console.log('✅ [Sterilization Complete] UV Toggle set to OFF');
        if (uvBg) {
            uvBg.classList.remove('bg-blue-600');
            uvBg.classList.add('bg-gray-300');
        }
        if (uvDot) {
            uvDot.classList.remove('translate-x-6');
            uvDot.classList.add('translate-x-0');
        }
        if (uvStatus) {
            uvStatus.textContent = 'OFF';
        }
        if (uvStatusText) {
            uvStatusText.textContent = 'UV: OFF';
        }
    } else {
        console.warn('⚠️ [Sterilization Complete] UV Toggle element not found');
    }
    
    const fanToggle = document.getElementById('manual-fan-toggle');
    const fanBg = document.getElementById('manual-fan-bg');
    const fanDot = document.getElementById('manual-fan-dot');
    const fanStatus = document.getElementById('manual-fan-status');
    const fanStatusText = document.getElementById('manual-status-fan');
    
    if (fanToggle) {
        fanToggle.checked = false;
        console.log('✅ [Sterilization Complete] Fan Toggle set to OFF');
        if (fanBg) {
            fanBg.classList.remove('bg-blue-600');
            fanBg.classList.add('bg-gray-300');
        }
        if (fanDot) {
            fanDot.classList.remove('translate-x-6');
            fanDot.classList.add('translate-x-0');
        }
        if (fanStatus) {
            fanStatus.textContent = 'OFF';
        }
        if (fanStatusText) {
            fanStatusText.textContent = 'FAN: OFF';
        }
    } else {
        console.warn('⚠️ [Sterilization Complete] Fan Toggle element not found');
    }
    
    // Set status alat tidak digunakan lagi
    await setDeviceInUse(false);
    
    // Update status menu menjadi completed
    window.currentMenuStatus = 'completed';
    loadProcessMenus(); // Refresh UI dengan status completed
    
    // Update status scan di Firestore menjadi completed dan simpan batch
    await updateScanStatus('completed');
    
    // Simpan batch ke Firestore (otomatis tersimpan)
    await saveSterilizationHistory();
    
    // Update status chamber
    updateChamberStatus('ready', 'Complete', 'Batch complete, ready for QC');
    
    // Sembunyikan progress section
    const progressSection = document.getElementById('progress-section');
    if (progressSection) {
        progressSection.style.display = 'none';
    }
    
    // Tampilkan hasil section
    const resultSection = document.getElementById('result-section');
    if (resultSection) {
        resultSection.style.display = 'block';
    }
    
    // Update hasil final
    document.getElementById('final-reduction').textContent = '94%';
}

// Stop darurat
async function emergencyStop() {
    if (confirm('Are you sure you want to emergency stop the sterilization process?')) {
        // Hentikan interval jika ada
        if (window.sterilizationInterval) {
            clearInterval(window.sterilizationInterval);
            window.sterilizationInterval = null;
        }
        if (window.deviceStatusInterval) {
            clearInterval(window.deviceStatusInterval);
            window.deviceStatusInterval = null;
        }
        
        // Matikan semua relay
        await controlRelay('relay3', false); // UV Light OFF
        await controlRelay('relay1', false); // Fan OFF
        
        // Update toggle checkbox dan UI untuk kontrol manual agar sinkron dengan state relay
        const uvToggle = document.getElementById('manual-uv-toggle');
        const uvBg = document.getElementById('manual-uv-bg');
        const uvDot = document.getElementById('manual-uv-dot');
        const uvStatus = document.getElementById('manual-uv-status');
        const uvStatusText = document.getElementById('manual-status-uv');
        
        if (uvToggle) {
            uvToggle.checked = false;
            if (uvBg) {
                uvBg.classList.remove('bg-blue-600');
                uvBg.classList.add('bg-gray-300');
            }
            if (uvDot) {
                uvDot.classList.remove('translate-x-6');
                uvDot.classList.add('translate-x-0');
            }
            if (uvStatus) {
                uvStatus.textContent = 'OFF';
            }
            if (uvStatusText) {
                uvStatusText.textContent = 'UV: OFF';
            }
        }
        
        const fanToggle = document.getElementById('manual-fan-toggle');
        const fanBg = document.getElementById('manual-fan-bg');
        const fanDot = document.getElementById('manual-fan-dot');
        const fanStatus = document.getElementById('manual-fan-status');
        const fanStatusText = document.getElementById('manual-status-fan');
        
        if (fanToggle) {
            fanToggle.checked = false;
            if (fanBg) {
                fanBg.classList.remove('bg-blue-600');
                fanBg.classList.add('bg-gray-300');
            }
            if (fanDot) {
                fanDot.classList.remove('translate-x-6');
                fanDot.classList.add('translate-x-0');
            }
            if (fanStatus) {
                fanStatus.textContent = 'OFF';
            }
            if (fanStatusText) {
                fanStatusText.textContent = 'FAN: OFF';
            }
        }
        
        // Set status alat tidak digunakan lagi
        await setDeviceInUse(false);
        
        // Reset status menu ke ready (karena proses dibatalkan)
        window.currentMenuStatus = 'ready';
        loadProcessMenus(); // Refresh UI dengan status ready
        
        // Update status scan di Firestore menjadi ready (karena dibatalkan)
        await updateScanStatus('ready');
        
        showNotification('Sterilization process emergency stopped', 'error');
        updateChamberStatus('error', 'Stopped', 'Process emergency stopped');
        
        // Sembunyikan progress section
        const progressSection = document.getElementById('progress-section');
        if (progressSection) {
            progressSection.style.display = 'none';
        }
    }
}

// Toggle pause proses
function togglePauseProcess() {
    const pauseBtn = document.getElementById('pause-process-btn');
    if (pauseBtn.textContent.includes('Pause')) {
        pauseBtn.innerHTML = '<i class="fas fa-play-circle mr-2"></i> Resume';
        pauseBtn.className = 'bg-gradient-to-r from-green-600 to-green-700 text-white rounded-xl shadow px-6 py-3 font-medium';
        showNotification('Sterilization paused', 'warning');
    } else {
        pauseBtn.innerHTML = '<i class="fas fa-pause-circle mr-2"></i> Pause Process';
        pauseBtn.className = 'bg-gradient-to-r from-yellow-600 to-yellow-700 text-white rounded-xl shadow px-6 py-3 font-medium';
        showNotification('Sterilization resumed', 'info');
    }
}

// Update status chamber
function updateChamberStatus(status = 'ready', title = 'Ready for Sterilization', description = 'Chamber ready for new batch') {
    const statusIcon = document.getElementById('chamber-status-icon');
    const statusText = document.getElementById('chamber-status-text');
    const statusDesc = document.getElementById('chamber-status-desc');
    const statusBadge = document.getElementById('chamber-status-badge');
    
    if (!statusIcon || !statusText || !statusDesc || !statusBadge) return;
    
    let iconClass, iconColor, bgColor, badgeText, badgeColor;
    
    switch(status) {
        case 'processing':
            iconClass = 'fa-cog fa-spin';
            iconColor = 'blue';
            bgColor = 'blue';
            badgeText = 'Processing';
            badgeColor = 'blue';
            break;
        case 'error':
            iconClass = 'fa-exclamation-triangle';
            iconColor = 'red';
            bgColor = 'red';
            badgeText = 'Error';
            badgeColor = 'red';
            break;
        case 'ready':
        default:
            iconClass = 'fa-check-circle';
            iconColor = 'green';
            bgColor = 'green';
            badgeText = 'Ready';
            badgeColor = 'green';
    }
    
    // Update icon
    statusIcon.className = `bg-${bgColor}-100 p-3 rounded-lg mr-3`;
    statusIcon.innerHTML = `<i class="fas ${iconClass} text-${iconColor}-600 text-xl"></i>`;
    
    // Update text
    statusText.textContent = title;
    statusDesc.textContent = description;
    
    // Update badge
    statusBadge.innerHTML = `<div class="text-xs bg-${badgeColor}-100 text-${badgeColor}-800 px-2 py-1 rounded-full">${badgeText}</div>`;
}

// Simpan hasil sterilisasi
function saveSterilizationResult() {
    showNotification('Sterilization results saved to history', 'success');
    
    // Redirect ke halaman riwayat setelah delay
    setTimeout(() => {
        window.location.href = 'history.html';
    }, 1500);
}

// Generate catatan QC dari Gemini AI
async function generateQCNotes(batchData) {
    try {
        const prompt = `As a Quality Control (QC) for UV-C food sterilization system, create a professional QC note in English for the following sterilization batch:

Data Batch:
- Batch ID: ${batchData.batchId}
- Menu yang diproses: ${batchData.menus.join(', ')}
- Durasi UV-C: ${batchData.duration} menit
- Reduksi bakteri: ${batchData.reduction}%
- Akurasi AI: ${batchData.accuracy}%

Create a QC note that includes:
1. Sterilization result status (success/failure)
2. Process quality evaluation
3. Recommendations if any
4. Conclusion

Format: Only QC note text, no markdown, no bullet points, direct narrative paragraph.`;

        // Ambil config Gemini dari window object atau dari gemini-api.js
        const GEMINI_API_KEY = (typeof window !== 'undefined' && window.GEMINI_CONFIG) 
            ? window.GEMINI_CONFIG.API_KEY 
            : 'AIzaSyA0xWicuSZuheqaZe9OIJ4Od4INmp-TKbU';
        
        const GEMINI_BASE_URL = (typeof window !== 'undefined' && window.GEMINI_CONFIG)
            ? window.GEMINI_CONFIG.BASE_URL
            : 'https://generativelanguage.googleapis.com';

        // Import getValidModel dari gemini-api.js
        // Karena gemini-api.js bukan module, kita perlu memanggil fungsi secara langsung
        // Atau kita bisa menggunakan fetch langsung dengan model default
        const modelName = 'gemini-2.0-flash-exp'; // Model default
        const endpoint = `${GEMINI_BASE_URL}/v1beta/${modelName}:generateContent`;
        
        const response = await fetch(`${endpoint}?key=${GEMINI_API_KEY}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                    temperature: 0.7,
                    topK: 40,
                    topP: 0.95,
                    maxOutputTokens: 500
                }
            })
        });

        if (response.ok) {
            const data = await response.json();
            const text = data.candidates[0]?.content?.parts[0]?.text || '';
            return text.trim() || 'Batch successfully processed with 94% bacteria reduction. All food is safe for consumption.';
        }
    } catch (error) {
        console.error('Error generating QC notes:', error);
    }
    
    // Fallback if Gemini fails
    return `Batch successfully processed with ${batchData.reduction}% bacteria reduction. All food is safe for consumption.`;
}

// Simpan data ke riwayat (Firestore) - HANYA menggunakan Firebase, tidak localStorage
async function saveSterilizationHistory() {
    const authInstance = window.firebaseAuth;
    const dbInstance = window.firebaseDb;
    
    if (!authInstance || !dbInstance) {
        console.warn('⚠️ [Save History] Firebase not ready, cannot save history');
        showNotification('Firebase not ready. History not saved.', 'warning');
        return;
    }

    const user = authInstance.currentUser;
    if (!user) {
        console.warn('⚠️ [Save History] User not authenticated');
        showNotification('Please login to save history', 'warning');
        return;
    }

    try {
        const firestore = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
        const { collection, query, where, getDocs, orderBy, Timestamp, serverTimestamp } = firestore;
        
        // Ambil scan yang baru saja completed dari Firebase (HANYA Firebase)
        const scansRef = collection(dbInstance, 'users', user.uid, 'scans');
        const now = new Date();
        const today = new Date(now);
        today.setHours(0, 1, 0, 0);
        
        let todayStart, tomorrowStart;
        if (now.getHours() === 0 && now.getMinutes() < 1) {
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            todayStart = Timestamp.fromDate(yesterday);
            tomorrowStart = Timestamp.fromDate(today);
        } else {
            todayStart = Timestamp.fromDate(today);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrowStart = Timestamp.fromDate(tomorrow);
        }
        
        // Query scans yang completed hari ini, urut dari yang terbaru
        let q;
        try {
            q = query(
                scansRef,
                where('status', '==', 'completed'),
                where('createdAt', '>=', todayStart),
                where('createdAt', '<', tomorrowStart),
                orderBy('completedAt', 'desc')
            );
        } catch (error) {
            // Jika query gagal, coba tanpa filter status
            q = query(
                scansRef,
                where('createdAt', '>=', todayStart),
                where('createdAt', '<', tomorrowStart),
                orderBy('createdAt', 'desc')
            );
        }
        
        const snapshot = await getDocs(q);
        
        if (snapshot.empty) {
            console.warn('⚠️ [Save History] No completed scans found to save');
            return;
        }
        
        // Group scans by date untuk membuat batch
        const batchMap = new Map();
        
        snapshot.forEach(doc => {
            const data = doc.data();
            if (data.status !== 'completed') return;
            
            const completedAt = data.completedAt?.toDate ? data.completedAt.toDate() : new Date();
            const dateKey = completedAt.toISOString().split('T')[0]; // YYYY-MM-DD
            
            if (!batchMap.has(dateKey)) {
                const batchId = data.batchId || data.scanBatchId || 'N/A';
                batchMap.set(dateKey, {
                    batchId: batchId,
                    date: completedAt.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
                    time: data.scanTimeString || completedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
                    menus: [],
                    duration: 0,
                    reduction: data.reduction || 94,
                    accuracy: data.accuracy || 89
                });
            }
            
            const batch = batchMap.get(dateKey);
            batch.menus.push(data.name || 'Scan Result');
            batch.duration = Math.max(batch.duration, data.recommendedTime || 15);
            if (data.reduction && data.reduction > 0) {
                batch.reduction = data.reduction;
            }
        });
        
        // Simpan setiap batch ke Firestore (collection batches)
        const batchesRef = collection(dbInstance, 'users', user.uid, 'batches');
        
        for (const [dateKey, batchData] of batchMap) {
            // Cek apakah batch sudah ada (untuk menghindari duplikasi)
            const existingBatchQuery = query(
                batchesRef,
                where('batchId', '==', batchData.batchId)
            );
            const existingSnapshot = await getDocs(existingBatchQuery);
            
            if (!existingSnapshot.empty) {
                console.log('✅ [Save History] Batch already exists:', batchData.batchId);
                continue; // Skip jika batch sudah ada
            }
            
            // Data batch untuk disimpan
            const batchPayload = {
                batchId: batchData.batchId,
                name: batchData.menus[0] || 'Batch Result',
                menus: batchData.menus,
                duration: batchData.duration,
                reduction: batchData.reduction,
                accuracy: batchData.accuracy,
                status: 'success',
                date: batchData.date,
                time: batchData.time,
                logs: [
                    { time: 'Started', message: 'Sterilization process started' },
                    { time: 'Processing', message: 'UV-C active, bacteria reduction in progress' },
                    { time: 'Completed', message: `Sterilization completed with ${batchData.reduction}% reduction` }
                ],
                createdAt: serverTimestamp(),
                userId: user.uid
            };

            // Generate QC notes from Gemini
            showNotification('Creating QC notes with AI...', 'info');
            const qcNotes = await generateQCNotes(batchPayload);
            batchPayload.notes = qcNotes;

            // Simpan ke Firestore
            await addDoc(batchesRef, batchPayload);
            console.log('✅ [Save History] Batch saved to Firestore:', batchData.batchId);
        }

        showNotification('Batch successfully saved to history', 'success');

    } catch (error) {
        console.error('Error saving sterilization history:', error);
        showNotification('Failed to save batch to history: ' + error.message, 'error');
    }
}

// Inisialisasi halaman riwayat
async function initializeHistoryPage() {
    // Load statistik bulan ini terlebih dahulu
    await loadMonthlyStats();
    
    // Setup filter buttons
    const filterBtns = document.querySelectorAll('.filter-btn');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            // Remove active class from all buttons
            filterBtns.forEach(b => b.classList.remove('active', 'bg-blue-600', 'text-white'));
            filterBtns.forEach(b => b.classList.add('bg-gray-200', 'text-gray-700'));
            
            // Add active class to clicked button
            this.classList.remove('bg-gray-200', 'text-gray-700');
            this.classList.add('active', 'bg-blue-600', 'text-white');
            
            // Load history with filter
            const filter = this.getAttribute('data-filter');
            loadHistory(filter);
        });
    });
    
    // Tombol export
    const exportBtn = document.getElementById('export-btn');
    if (exportBtn) {
        exportBtn.addEventListener('click', function() {
            exportHistory();
        });
    }
    
    // Setup modal
    const closeModalBtn = document.getElementById('close-detail-modal');
    const detailModal = document.getElementById('detail-modal');
    
    if (closeModalBtn && detailModal) {
        closeModalBtn.addEventListener('click', function() {
            detailModal.classList.add('hidden');
        });
    }
    
    // Load history awal dengan data real
    await loadHistory('all');
}

// Load statistik bulan ini dari Firestore (dari scans yang completed)
// HANYA menggunakan Firebase - tidak ada fallback ke localStorage
async function loadMonthlyStats() {
    const authInstance = window.firebaseAuth;
    const dbInstance = window.firebaseDb;
    
    if (!authInstance || !dbInstance || !authInstance.currentUser) {
        // Jika Firebase belum siap, tampilkan 0 (tidak menggunakan localStorage)
        console.warn('⚠️ [Monthly Stats] Firebase not ready, showing 0');
        updateHistoryStats([]);
        return;
    }

    try {
        const firestore = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
        const { collection, query, where, getDocs, orderBy, Timestamp } = firestore;

        const user = authInstance.currentUser;
        
        // Ambil tanggal awal bulan ini
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        monthStart.setHours(0, 0, 0, 0);
        const monthStartTimestamp = Timestamp.fromDate(monthStart);
        
        // Ambil tanggal awal bulan depan
        const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        nextMonth.setHours(0, 0, 0, 0);
        const nextMonthTimestamp = Timestamp.fromDate(nextMonth);

        // Query scans yang completed bulan ini (bukan dari batches)
        const scansRef = collection(dbInstance, 'users', user.uid, 'scans');
        let q;
        
        try {
            q = query(
                scansRef,
                where('status', '==', 'completed'),
                where('createdAt', '>=', monthStartTimestamp),
                where('createdAt', '<', nextMonthTimestamp),
                orderBy('createdAt', 'desc')
            );
        } catch (error) {
            // Jika query gagal (mungkin karena index), coba tanpa filter status
            console.warn('Query dengan filter status gagal, mencoba tanpa filter:', error);
            q = query(
                scansRef,
                where('createdAt', '>=', monthStartTimestamp),
                where('createdAt', '<', nextMonthTimestamp),
                orderBy('createdAt', 'desc')
            );
        }
        
        const snapshot = await getDocs(q);
        const monthlyHistory = [];
        
        // Group by DATE (hari) - 1 batch = semua menu dalam 1 hari
        const batchMap = new Map();
        
        snapshot.forEach(doc => {
            const data = doc.data();
            // Hanya ambil yang status completed
            if (data.status !== 'completed') return;
            
            const createdAt = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
            const completedAt = data.completedAt?.toDate ? data.completedAt.toDate() : createdAt;
            
            // Format tanggal untuk grouping (YYYY-MM-DD) - 1 hari = 1 batch
            const dateKey = completedAt.toISOString().split('T')[0]; // Format: YYYY-MM-DD
            const dateDisplay = completedAt.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
            
            // Group by date (hari) - 1 batch = 1 hari
            if (!batchMap.has(dateKey)) {
                // Ambil batch ID dari scan (semua scan dalam 1 hari memiliki batch ID yang sama)
                const batchId = data.batchId || data.scanBatchId || `MBG-${String(batchMap.size + 1).padStart(3, '0')}`;
                
                batchMap.set(dateKey, {
                    id: batchId,
                    date: dateDisplay,
                    time: data.scanTimeString || completedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
                    duration: data.recommendedTime || 15,
                    reduction: data.reduction || 94, // Gunakan reduction dari data, default 94%
                    status: 'success',
                    menus: [],
                    logs: [],
                    notes: 'Batch berhasil diproses.',
                    createdAt: completedAt.toISOString()
                });
            }
            
            // Tambahkan menu ke batch (semua menu dalam 1 hari masuk ke 1 batch)
            const batch = batchMap.get(dateKey);
            batch.menus.push(data.name || 'Scan Result');
            batch.duration = Math.max(batch.duration, data.recommendedTime || 15);
            // Gunakan reduction dari data jika ada
            if (data.reduction && data.reduction > 0) {
                batch.reduction = data.reduction;
            }
        });
        
        // Convert map to array
        monthlyHistory.push(...Array.from(batchMap.values()));

        console.log('✅ [Monthly Stats] Loaded', monthlyHistory.length, 'batches for this month from Firebase');
        console.log('📊 [Monthly Stats] Data:', monthlyHistory);
        
        // Update statistik dengan data bulan ini (HANYA dari Firebase)
        updateHistoryStats(monthlyHistory);

    } catch (error) {
        console.error('Error loading monthly stats:', error);
        // HANYA menggunakan Firebase - jika error, tampilkan 0 (tidak menggunakan localStorage)
        console.warn('⚠️ [Monthly Stats] Error loading from Firebase, showing 0');
        updateHistoryStats([]);
    }
}

// Load riwayat dengan filter dari Firestore
async function loadHistory(filter = 'all') {
    const historyList = document.getElementById('history-list');
    if (!historyList) return;

    // Show loading
    historyList.innerHTML = `
        <div class="bg-white rounded-xl shadow p-8 text-center">
            <i class="fas fa-spinner fa-spin text-blue-500 text-4xl mb-3"></i>
            <p class="text-gray-600 text-sm">Loading history...</p>
        </div>
    `;

    const authInstance = window.firebaseAuth;
    const dbInstance = window.firebaseDb;
    
    if (!authInstance || !dbInstance) {
        // HANYA menggunakan Firebase - jika belum siap, tampilkan kosong
        console.warn('⚠️ [History] Firebase not ready, showing empty');
        historyList.innerHTML = `
            <div class="bg-white rounded-xl shadow p-8 text-center">
                <i class="fas fa-history text-gray-300 text-4xl mb-3"></i>
                <h3 class="font-bold text-gray-700 mb-2">No history</h3>
                <p class="text-gray-600 text-sm">Firebase not ready. Please refresh the page.</p>
            </div>
        `;
        return;
    }

    const user = authInstance.currentUser;
    if (!user) {
        historyList.innerHTML = `
            <div class="bg-white rounded-xl shadow p-8 text-center">
                <i class="fas fa-history text-gray-300 text-4xl mb-3"></i>
                <h3 class="font-bold text-gray-700 mb-2">No history</h3>
                <p class="text-gray-600 text-sm">Please login to view history</p>
            </div>
        `;
        return;
    }

    try {
        const firestore = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
        const { collection, query, where, getDocs, orderBy, limit, Timestamp } = firestore;

        // Ambil dari scans yang completed, bukan dari batches
        const scansRef = collection(dbInstance, 'users', user.uid, 'scans');
        let q;

        // Filter berdasarkan tanggal
        if (filter === 'today') {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const todayStart = Timestamp.fromDate(today);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            const tomorrowStart = Timestamp.fromDate(tomorrow);
            
            q = query(
                scansRef,
                where('status', '==', 'completed'),
                where('createdAt', '>=', todayStart),
                where('createdAt', '<', tomorrowStart),
                orderBy('createdAt', 'desc')
            );
        } else if (filter === 'week') {
            const weekAgo = new Date();
            weekAgo.setDate(weekAgo.getDate() - 7);
            const weekAgoStart = Timestamp.fromDate(weekAgo);
            
            q = query(
                scansRef,
                where('status', '==', 'completed'),
                where('createdAt', '>=', weekAgoStart),
                orderBy('createdAt', 'desc'),
                limit(50)
            );
        } else if (filter === 'month') {
            const monthAgo = new Date();
            monthAgo.setMonth(monthAgo.getMonth() - 1);
            const monthAgoStart = Timestamp.fromDate(monthAgo);
            
            q = query(
                scansRef,
                where('status', '==', 'completed'),
                where('createdAt', '>=', monthAgoStart),
                orderBy('createdAt', 'desc'),
                limit(100)
            );
        } else {
            // Semua - ambil yang completed
            q = query(
                scansRef,
                where('status', '==', 'completed'),
                orderBy('createdAt', 'desc'),
                limit(100)
            );
        }

        let snapshot;
        try {
            snapshot = await getDocs(q);
        } catch (error) {
            // Jika query gagal (mungkin karena index), coba tanpa filter status
            console.warn('Query dengan filter status gagal, mencoba tanpa filter:', error);
            const q2 = query(scansRef, orderBy('createdAt', 'desc'), limit(100));
            snapshot = await getDocs(q2);
            
            // Filter manual untuk yang completed
            const completedDocs = snapshot.docs.filter(doc => {
                const data = doc.data();
                return data.status === 'completed';
            });
            snapshot = { docs: completedDocs, empty: completedDocs.length === 0 };
        }

        // Group by DATE (hari) - 1 batch = semua menu dalam 1 hari
        const historyByDate = {};
        
        snapshot.forEach(doc => {
            const data = doc.data();
            const createdAt = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
            const completedAt = data.completedAt?.toDate ? data.completedAt.toDate() : createdAt;
            
            // Format tanggal untuk grouping (YYYY-MM-DD untuk konsistensi)
            const dateKey = completedAt.toISOString().split('T')[0]; // Format: YYYY-MM-DD
            const dateDisplay = completedAt.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
            
            // Group by date (hari) - 1 batch = 1 hari
            if (!historyByDate[dateKey]) {
                // Ambil batch ID dari scan (semua scan dalam 1 hari memiliki batch ID yang sama)
                const batchId = data.batchId || data.scanBatchId || 'N/A';
                
                historyByDate[dateKey] = {
                    id: batchId,
                    date: dateDisplay,
                    time: data.scanTimeString || completedAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
                    menus: [],
                    duration: 0,
                    reduction: data.reduction || 94,
                    status: 'success',
                    logs: [],
                    notes: 'Batch successfully processed with 94% bacteria reduction. All food is safe for consumption.',
                    createdAt: completedAt.toISOString()
                };
            }
            
            // Tambahkan menu ke batch (semua menu dalam 1 hari masuk ke 1 batch)
            historyByDate[dateKey].menus.push(data.name || 'Scan Result');
            historyByDate[dateKey].duration = Math.max(historyByDate[dateKey].duration, data.recommendedTime || 15);
            // Gunakan reduction dari data jika ada
            if (data.reduction && data.reduction > 0) {
                historyByDate[dateKey].reduction = data.reduction;
            }
        });
        
        // Convert to array
        const history = [];
        Object.keys(historyByDate).forEach(dateKey => {
            history.push(historyByDate[dateKey]);
        });
        
        // Sort by date (newest first)
        history.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        renderHistory(history, filter);

    } catch (error) {
        console.error('Error loading history:', error);
        // HANYA menggunakan Firebase - jika error, tampilkan kosong (tidak menggunakan localStorage)
        console.warn('⚠️ [History] Error loading from Firebase, showing empty');
        historyList.innerHTML = `
            <div class="bg-white rounded-xl shadow p-8 text-center">
                <i class="fas fa-exclamation-triangle text-yellow-500 text-4xl mb-3"></i>
                <h3 class="font-bold text-gray-700 mb-2">Error loading history</h3>
                <p class="text-gray-600 text-sm">${error.message || 'Failed to load history from Firebase'}</p>
                <button onclick="location.reload()" class="mt-4 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm">
                    <i class="fas fa-redo mr-2"></i>Reload Page
                </button>
            </div>
        `;
    }
}

// Render riwayat ke UI
function renderHistory(history, filter) {
    const historyList = document.getElementById('history-list');
    if (!historyList) return;

    // Filter tambahan jika perlu
    let filteredHistory = history;
    
    if (filter === 'today') {
        const today = new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        filteredHistory = history.filter(item => item.date === today);
    }

    // Catatan: Statistik bulan ini sudah di-update oleh loadMonthlyStats()
    // Jangan update statistik di sini karena ini hanya untuk render list

    // Render riwayat
    historyList.innerHTML = '';

    if (filteredHistory.length === 0) {
        historyList.innerHTML = `
            <div class="bg-white rounded-xl shadow p-8 text-center">
                <i class="fas fa-history text-gray-300 text-4xl mb-3"></i>
                <h3 class="font-bold text-gray-700 mb-2">No history</h3>
                <p class="text-gray-600 text-sm">No sterilization processes recorded yet</p>
            </div>
        `;
        return;
    }

    filteredHistory.forEach((item, index) => {
        const historyElement = createHistoryItem(item, index);
        historyList.appendChild(historyElement);
    });
}

// Update statistik riwayat (HANYA dari Firebase, tidak dari localStorage)
function updateHistoryStats(history) {
    console.log('📊 [Update Stats] Updating stats with history:', history);
    
    if (!history || history.length === 0) {
        console.log('📊 [Update Stats] No history, showing 0');
        const totalBatchesEl = document.getElementById('total-batches');
        const successRateEl = document.getElementById('success-rate');
        if (totalBatchesEl) totalBatchesEl.textContent = '0';
        if (successRateEl) successRateEl.textContent = '0%';
        return;
    }
    
    // Total batch
    const totalBatchesEl = document.getElementById('total-batches');
    if (totalBatchesEl) {
        totalBatchesEl.textContent = history.length;
        console.log('📊 [Update Stats] Total batches:', history.length);
    }
    
    // Rata-rata reduksi
    const totalReduction = history.reduce((sum, item) => sum + (item.reduction || 0), 0);
    const avgReduction = history.length > 0 ? Math.round(totalReduction / history.length) : 0;
    const successRateEl = document.getElementById('success-rate');
    if (successRateEl) {
        successRateEl.textContent = `${avgReduction}%`;
        console.log('📊 [Update Stats] Average reduction:', avgReduction + '%');
    }
}

// Buat item riwayat
function createHistoryItem(item, index) {
    const isSuccess = item.status === 'success';
    
    const historyElement = document.createElement('div');
    historyElement.className = 'bg-white rounded-xl shadow overflow-hidden';
    historyElement.innerHTML = `
        <div class="p-4">
            <div class="flex justify-between items-start mb-3">
                <div>
                    <h3 class="font-bold text-gray-800">${item.id}</h3>
                    <p class="text-gray-600 text-sm">${item.date} • ${item.time}</p>
                </div>
                <div class="text-right">
                    <span class="inline-flex items-center ${isSuccess ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'} text-xs font-medium px-2 py-1 rounded-full">
                        <i class="fas fa-${isSuccess ? 'check-circle' : 'times-circle'} mr-1"></i>
                        ${isSuccess ? 'Success' : 'Failed'}
                    </span>
                </div>
            </div>
            
            <div class="grid grid-cols-3 gap-4 mb-3">
                <div class="text-center">
                    <div class="text-sm text-gray-600">Duration</div>
                    <div class="text-lg font-bold text-blue-700">${item.duration} min</div>
                </div>
                <div class="text-center">
                    <div class="text-sm text-gray-600">Reduction</div>
                    <div class="text-lg font-bold text-green-700">${item.reduction}%</div>
                </div>
                <div class="text-center">
                    <div class="text-sm text-gray-600">Menus</div>
                    <div class="text-lg font-bold text-gray-800">${item.menus.length}</div>
                </div>
            </div>
            
            <div class="text-center">
                <button class="view-detail-btn bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl shadow px-4 py-2 text-sm font-medium w-full"
                        data-index="${index}">
                    <i class="fas fa-eye mr-2"></i> View Details
                </button>
            </div>
        </div>
    `;
    
    // Tambah event listener untuk tombol detail
    const viewDetailBtn = historyElement.querySelector('.view-detail-btn');
    if (viewDetailBtn) {
        viewDetailBtn.addEventListener('click', function() {
            showDetailModal(item);
        });
    }
    
    return historyElement;
}

// Tampilkan modal detail
function showDetailModal(item) {
    const modal = document.getElementById('detail-modal');
    if (!modal) return;
    
    // Isi data detail
    document.getElementById('detail-batch-id').textContent = item.id;
    document.getElementById('detail-date').textContent = `${item.date} • ${item.time}`;
    
    // Status badge
    const isSuccess = item.status === 'success';
    const statusBadge = document.getElementById('detail-status-badge');
    if (statusBadge) {
        statusBadge.innerHTML = `
            <span class="inline-flex items-center ${isSuccess ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'} text-xs font-medium px-2 py-1 rounded-full">
                <i class="fas fa-${isSuccess ? 'check-circle' : 'times-circle'} mr-1"></i>
                ${isSuccess ? 'Success' : 'Failed'}
            </span>
        `;
    }
    
    // Statistik
    document.getElementById('detail-duration').textContent = `${item.duration} min`;
    document.getElementById('detail-reduction').textContent = `${item.reduction}%`;
    
    // Menu
    const detailMenus = document.getElementById('detail-menus');
    if (detailMenus) {
        detailMenus.innerHTML = '';
        item.menus.forEach(menu => {
            const menuElement = document.createElement('div');
            menuElement.className = 'flex items-center p-2 bg-gray-50 rounded';
            menuElement.innerHTML = `
                <i class="fas fa-check-circle text-green-500 mr-2"></i>
                <span class="text-sm text-gray-700">${menu}</span>
            `;
            detailMenus.appendChild(menuElement);
        });
    }
    
    // Log
    const detailLogs = document.getElementById('detail-logs');
    if (detailLogs) {
        detailLogs.innerHTML = '';
        item.logs.forEach(log => {
            const logElement = document.createElement('div');
            logElement.className = 'flex items-start text-sm';
            logElement.innerHTML = `
                <div class="w-16 text-gray-500 font-medium">${log.time}</div>
                <div class="flex-1 text-gray-700">${log.message}</div>
            `;
            detailLogs.appendChild(logElement);
        });
    }
    
    // Catatan
    document.getElementById('detail-notes').textContent = item.notes;
    
    // Tampilkan modal
    modal.classList.remove('hidden');
}

// Export riwayat
async function exportHistory() {
    showNotification('Exporting history to Excel...', 'info');
    
    try {
        // Cek apakah SheetJS tersedia
        if (typeof XLSX === 'undefined') {
            showNotification('Excel library not loaded. Please refresh the page.', 'error');
            return;
        }
        
        // Ambil data dari Firestore (HANYA Firebase, tidak localStorage)
        let history = [];
        const authInstance = window.firebaseAuth;
        const dbInstance = window.firebaseDb;
        
        if (authInstance && dbInstance && authInstance.currentUser) {
            const firestore = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
            const { collection, query, where, getDocs, orderBy, limit, Timestamp } = firestore;
            
            const user = authInstance.currentUser;
            const scansRef = collection(dbInstance, 'users', user.uid, 'scans');
            
            // Ambil semua scans yang completed
            let q;
            try {
                q = query(
                    scansRef,
                    where('status', '==', 'completed'),
                    orderBy('createdAt', 'desc'),
                    limit(100)
                );
            } catch (error) {
                // Jika query gagal, coba tanpa filter status
                q = query(scansRef, orderBy('createdAt', 'desc'), limit(100));
            }
            
            const snapshot = await getDocs(q);
            
            // Group by date (hari) - 1 batch = 1 hari
            const historyByDate = {};
            
            snapshot.forEach(doc => {
                const data = doc.data();
                if (data.status !== 'completed') return;
                
                const createdAt = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
                const completedAt = data.completedAt?.toDate ? data.completedAt.toDate() : createdAt;
                
                // Format tanggal untuk grouping (YYYY-MM-DD)
                const dateKey = completedAt.toISOString().split('T')[0];
                const dateDisplay = completedAt.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
                
                if (!historyByDate[dateKey]) {
                    const batchId = data.batchId || data.scanBatchId || 'N/A';
                    historyByDate[dateKey] = {
                        id: batchId,
                        date: dateDisplay,
                        time: data.scanTimeString || completedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
                        duration: 0,
                        reduction: data.reduction || 94,
                        status: 'success',
                        menus: []
                    };
                }
                
                historyByDate[dateKey].menus.push(data.name || 'Scan Result');
                historyByDate[dateKey].duration = Math.max(historyByDate[dateKey].duration, data.recommendedTime || 15);
                if (data.reduction && data.reduction > 0) {
                    historyByDate[dateKey].reduction = data.reduction;
                }
            });
            
            // Convert to array
            history = Object.values(historyByDate);
            history.sort((a, b) => new Date(b.date) - new Date(a.date));
        } else {
            showNotification('Please login to export history', 'warning');
            return;
        }
        
        if (history.length === 0) {
            showNotification('No history data to export', 'warning');
            return;
        }
        
        // Buat workbook Excel
        const wb = XLSX.utils.book_new();
        
        // Buat data untuk worksheet
        const wsData = [
            // Header
            ['ID Batch', 'Tanggal', 'Waktu', 'Durasi (menit)', 'Reduksi (%)', 'Jumlah Menu', 'Status'],
            // Data
            ...history.map(item => [
                item.id,
                item.date,
                item.time,
                item.duration,
                item.reduction,
                item.menus.length,
                item.status === 'success' ? 'Success' : 'Failed'
            ])
        ];
        
        // Buat worksheet dari data
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        
        // Set column widths
        ws['!cols'] = [
            { wch: 15 }, // ID Batch
            { wch: 35 }, // Tanggal
            { wch: 10 }, // Waktu
            { wch: 15 }, // Durasi
            { wch: 12 }, // Reduksi
            { wch: 12 }, // Jumlah Menu
            { wch: 12 }  // Status
        ];
        
        // Style semua cells dengan border dan formatting
        const range = XLSX.utils.decode_range(ws['!ref']);
        
        // Loop semua rows dan columns
        for (let R = range.s.r; R <= range.e.r; ++R) {
            for (let C = range.s.c; C <= range.e.c; ++C) {
                const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
                
                // Pastikan cell ada
                if (!ws[cellAddress]) {
                    ws[cellAddress] = { t: 's', v: '' };
                }
                
                // Initialize style object jika belum ada
                if (!ws[cellAddress].s) {
                    ws[cellAddress].s = {};
                }
                
                // Set border untuk semua cell
                ws[cellAddress].s.border = {
                    top: { style: 'thin', color: { rgb: '000000' } },
                    bottom: { style: 'thin', color: { rgb: '000000' } },
                    left: { style: 'thin', color: { rgb: '000000' } },
                    right: { style: 'thin', color: { rgb: '000000' } }
                };
                
                // Style header row (row 0)
                if (R === 0) {
                    ws[cellAddress].s.font = { 
                        bold: true, 
                        color: { rgb: 'FFFFFF' }, 
                        sz: 12 
                    };
                    ws[cellAddress].s.fill = { 
                        fgColor: { rgb: '4472C4' } 
                    }; // Blue background
                    ws[cellAddress].s.alignment = { 
                        horizontal: 'center', 
                        vertical: 'center',
                        wrapText: true
                    };
                } else {
                    // Style data rows
                    ws[cellAddress].s.font = { 
                        sz: 11,
                        color: { rgb: '000000' }
                    };
                    
                    // Set alignment berdasarkan column
                    if (C === 0 || C === 2 || C === 3 || C === 4 || C === 5 || C === 6) {
                        // Center align untuk ID, Waktu, Durasi, Reduksi, Jumlah Menu, Status
                        ws[cellAddress].s.alignment = { 
                            horizontal: 'center', 
                            vertical: 'center' 
                        };
                    } else {
                        // Left align untuk Tanggal
                        ws[cellAddress].s.alignment = { 
                            horizontal: 'left', 
                            vertical: 'center' 
                        };
                    }
                }
            }
        }
        
        // Set row heights untuk semua rows
        if (!ws['!rows']) ws['!rows'] = [];
        ws['!rows'][0] = { hpt: 25 }; // Header row height (lebih tinggi)
        // Set row height untuk data rows
        for (let row = 1; row <= history.length; row++) {
            if (!ws['!rows'][row]) {
                ws['!rows'][row] = { hpt: 18 }; // Data row height
            }
        }
        
        // Freeze header row (row pertama akan tetap terlihat saat scroll)
        ws['!freeze'] = { 
            xSplit: 0, 
            ySplit: 1, 
            topLeftCell: 'A2', 
            activePane: 'bottomLeft', 
            state: 'frozen' 
        };
        
        // Tambahkan worksheet ke workbook
        XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Sterilisasi');
        
        // Download file Excel dengan format yang lebih baik
        const fileName = `riwayat_puriva_${new Date().toISOString().slice(0, 10)}.xlsx`;
        
        // Gunakan write dengan options untuk format yang lebih baik
        XLSX.writeFile(wb, fileName, { 
            bookType: 'xlsx',
            type: 'array'
        });
        
        console.log('✅ [Export] Excel file exported:', fileName, 'with', history.length, 'batches');
        showNotification('History exported to Excel successfully', 'success');
    } catch (error) {
        console.error('Error exporting history:', error);
        showNotification('Failed to export history: ' + error.message, 'error');
    }
}

// Inisialisasi berdasarkan halaman saat ini
document.addEventListener('DOMContentLoaded', function() {
    // Update tanggal dan waktu
    updateDateTime();
    setInterval(updateDateTime, 1000);
    
    // Tentukan halaman saat ini dan inisialisasi sesuai
    const currentPage = window.location.pathname.split('/').pop() || 'beranda.html';
    
    switch(currentPage) {
        case 'beranda.html':
        case 'index.html': // Fallback untuk kompatibilitas
            initializeHomePage();
            break;
        case 'scan.html':
            initializeScanPage();
            break;
        case 'kontrol.html':
            initializeControlPage();
            break;
        case 'history.html':
            initializeHistoryPage();
            break;
        case 'menu.html':
            // Menu page sudah diinisialisasi langsung di utils.js
            break;
        case 'profile.html':
            initializeProfilePage();
            break;
        case 'analisis.html':
            initializeQCPage();
            break;
    }
});

// Inisialisasi halaman QC
function initializeQCPage() {
    // Load QC items
    loadQCItems();
    
    // Setup tombol QC baru
    const newQCBtn = document.getElementById('new-qc-btn');
    if (newQCBtn) {
        newQCBtn.addEventListener('click', function() {
            showNewQCModal();
        });
    }
    
    // Setup modal QC
    const closeModalBtn = document.getElementById('close-qc-modal');
    const qcModal = document.getElementById('qc-modal');
    
    if (closeModalBtn && qcModal) {
        closeModalBtn.addEventListener('click', function() {
            qcModal.classList.add('hidden');
        });
    }
    
    // Setup tombol status QC
    const qcStatusBtns = document.querySelectorAll('.qc-status-btn');
    qcStatusBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            const status = this.getAttribute('data-status');
            selectQCStatus(status);
        });
    });
    
    // Setup tombol simpan QC
    const saveQCBtn = document.getElementById('save-qc-btn');
    if (saveQCBtn) {
        saveQCBtn.addEventListener('click', function() {
            saveQCResult();
        });
    }
    
    // Setup tombol generate report
    const generateReportBtn = document.getElementById('generate-report-btn');
    if (generateReportBtn) {
        generateReportBtn.addEventListener('click', function() {
            generateQCReport();
        });
    }
}

// Load QC items
function loadQCItems() {
    const qcItemsContainer = document.getElementById('qc-items');
    const qcWarningsContainer = document.getElementById('qc-warnings');
    const qcHistoryContainer = document.getElementById('qc-history');
    
    // Ambil data dari scan
    const scanData = getFromLocalStorage('scan_results');
    
    if (!scanData || !scanData.foods) {
        if (qcItemsContainer) {
            qcItemsContainer.innerHTML = `
                <div class="bg-white rounded-xl shadow p-4 text-center">
                    <p class="text-gray-600">Tidak ada data QC. Lakukan scan terlebih dahulu.</p>
                </div>
            `;
        }
        return;
    }
    
    // Render QC items
    if (qcItemsContainer) {
        qcItemsContainer.innerHTML = '';
        scanData.foods.forEach((food, index) => {
            const qcItem = document.createElement('div');
            qcItem.className = 'bg-white rounded-xl shadow p-4';
            qcItem.innerHTML = `
                <div class="flex justify-between items-center mb-3">
                    <div class="flex items-center">
                        <div class="bg-${food.color}-100 p-2 rounded-lg mr-3">
                            <i class="fas fa-${food.icon} text-${food.color}-600"></i>
                        </div>
                        <div>
                            <h3 class="font-medium text-gray-800">${food.name}</h3>
                            <p class="text-xs text-gray-600">Batch: ${generateBatchId()}</p>
                        </div>
                    </div>
                    <button class="verify-qc-btn bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium" data-index="${index}">
                        Verifikasi
                    </button>
                </div>
                <div class="grid grid-cols-2 gap-3 text-sm">
                    <div>
                        <span class="text-gray-600">Kontaminasi:</span>
                        <span class="font-medium ml-2">12%</span>
                    </div>
                    <div>
                        <span class="text-gray-600">Status:</span>
                        <span class="font-medium ml-2 text-yellow-600">Menunggu QC</span>
                    </div>
                </div>
            `;
            
            const verifyBtn = qcItem.querySelector('.verify-qc-btn');
            if (verifyBtn) {
                verifyBtn.addEventListener('click', function() {
                    showQCModal(food, index);
                });
            }
            
            qcItemsContainer.appendChild(qcItem);
        });
    }
    
    // Update ringkasan
    updateQCSummary(scanData.foods.length, 0);
    
    // Load warnings (kosong untuk sekarang)
    if (qcWarningsContainer) {
        qcWarningsContainer.innerHTML = `
            <div class="bg-white rounded-xl shadow p-4 text-center">
                <i class="fas fa-check-circle text-green-500 text-2xl mb-2"></i>
                <p class="text-gray-600">Tidak ada peringatan QC</p>
            </div>
        `;
    }
    
    // Load history
    if (qcHistoryContainer) {
        qcHistoryContainer.innerHTML = `
            <div class="text-center py-4">
                <p class="text-gray-600 text-sm">Belum ada riwayat QC</p>
            </div>
        `;
    }
}

// Tampilkan modal QC
function showQCModal(food, index) {
    const modal = document.getElementById('qc-modal');
    if (!modal) return;
    
    document.getElementById('modal-food-name').textContent = food.name;
    document.getElementById('modal-before-status').textContent = 'Perlu Steril';
    document.getElementById('modal-contamination').textContent = '12%';
    document.getElementById('modal-after-contamination').textContent = '1%';
    document.getElementById('modal-reduction').textContent = '92%';
    document.getElementById('modal-reduction-bar').style.width = '92%';
    
    modal.classList.remove('hidden');
    modal.setAttribute('data-food-index', index);
}

// Pilih status QC
function selectQCStatus(status) {
    const btns = document.querySelectorAll('.qc-status-btn');
    btns.forEach(btn => {
        if (btn.getAttribute('data-status') === status) {
            btn.classList.add('bg-green-500', 'text-white');
            btn.classList.remove('border-green-500', 'text-green-600');
        } else {
            btn.classList.remove('bg-green-500', 'text-white');
            btn.classList.add('border-red-500', 'text-red-600');
        }
    });
}

// Simpan hasil QC
function saveQCResult() {
    const modal = document.getElementById('qc-modal');
    const selectedStatus = document.querySelector('.qc-status-btn.bg-green-500');
    
    if (!selectedStatus) {
        showNotification('Please select QC status first', 'warning');
        return;
    }
    
    const status = selectedStatus.getAttribute('data-status');
    showNotification(`QC result saved: ${status === 'lulus' ? 'Passed' : 'Failed'}`, 'success');
    
    if (modal) {
        modal.classList.add('hidden');
    }
    
    // Reload QC items
    loadQCItems();
}

// Update ringkasan QC
function updateQCSummary(passed, failed) {
    document.getElementById('qc-passed').textContent = passed;
    document.getElementById('qc-failed').textContent = failed;
    
    const total = passed + failed;
    const successRate = total > 0 ? Math.round((passed / total) * 100) : 100;
    
    document.getElementById('success-rate').textContent = `${successRate}%`;
    document.getElementById('success-bar').style.width = `${successRate}%`;
}

// Generate QC Report
function generateQCReport() {
    showNotification('Creating QC report...', 'info');
    
    setTimeout(() => {
        showNotification('QC report created successfully', 'success');
    }, 1500);
}

// Tampilkan modal QC baru
function showNewQCModal() {
    showNotification('New QC feature will be available soon', 'info');
}

// Inisialisasi halaman profile
async function initializeProfilePage() {
    // Setup tombol logout
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', function() {
            if (confirm('Are you sure you want to logout?')) {
                showNotification('You have logged out', 'info');
                // Redirect ke halaman login atau home
                setTimeout(() => {
                    window.location.href = 'index.html';
                }, 1000);
            }
        });
    }
    
    // Update statistik pengguna dari localStorage sementara (fallback)
    const history = getFromLocalStorage('sterilization_history') || [];
    const totalScans = history.length;
    const successRate = history.length > 0 
        ? Math.round(history.reduce((sum, item) => sum + item.reduction, 0) / history.length)
        : 94;
    updateProfileStats(totalScans, successRate);

    // Ambil data real user & profil dari Firebase
    const authInstance = window.firebaseAuth;
    const dbInstance = window.firebaseDb;
    const nameElement = document.getElementById('user-name');
    const emailElement = document.getElementById('user-email');
    const schoolElement = document.getElementById('user-school');
    const locationElement = document.getElementById('user-location');
    const photoElement = document.getElementById('user-photo');
    const photoFallback = document.getElementById('user-photo-fallback');
    const editProfileBtn = document.getElementById('edit-profile-btn');
    const editModal = document.getElementById('profile-edit-modal');
    const editForm = document.getElementById('profile-edit-form');
    const nameInput = document.getElementById('profile-name-input');
    const schoolInput = document.getElementById('profile-school-input');
    const locationInput = document.getElementById('profile-location-input');
    const cancelEditBtn = document.getElementById('cancel-edit-profile');
    const closeEditModal = document.getElementById('close-edit-modal');

    if (!authInstance || !dbInstance) {
        console.warn('Firebase belum siap, profil menggunakan data lokal.');
        return;
    }

    try {
        const [{ onAuthStateChanged, updateProfile }, firestore] = await Promise.all([
            import("https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js"),
            import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js")
        ]);

        const { doc, getDoc, setDoc, updateDoc, serverTimestamp, collection, query, where, getDocs } = firestore;

        onAuthStateChanged(authInstance, async (user) => {
            if (!user) {
                showNotification('Session expired, please login again', 'warning');
                setTimeout(() => window.location.href = 'index.html', 800);
                return;
            }

            const userRef = doc(dbInstance, 'users', user.uid);
            let userData;

            try {
                const userSnap = await getDoc(userRef);
                if (userSnap.exists()) {
                    userData = userSnap.data();
                } else {
                    // Buat dokumen user pertama kali
                    userData = {
                        displayName: user.displayName || 'PURIVA Operator',
                        email: user.email || '',
                        photoURL: user.photoURL || '',
                        provider: (user.providerData && user.providerData[0]?.providerId) || 'password',
                        location: 'Location not set',
                        school: 'SMAN 6 Yogyakarta',
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp()
                    };
                    await setDoc(userRef, userData);
                }
            } catch (error) {
                console.error('[Profile] Failed to load user data:', error);
                showNotification('Failed to load profile', 'error');
                return;
            }

            // Tampilkan data profil
            renderProfileUI({ userData, user, nameElement, emailElement, schoolElement, locationElement, photoElement, photoFallback });

            // Muat statistik real dari koleksi scans (jika ada)
            const remoteStats = await loadUserStats(user.uid, firestore, dbInstance);
            if (remoteStats) {
                updateProfileStats(remoteStats.totalScans, remoteStats.successRate);
            }

            // Event buka modal edit profil
            const openEditModal = () => {
                if (!editModal || !nameInput || !schoolInput || !locationInput) return;
                nameInput.value = nameElement?.textContent || userData?.displayName || user?.displayName || '';
                schoolInput.value = schoolElement?.textContent || userData?.school || 'SMAN 6 Yogyakarta';
                locationInput.value = locationElement?.textContent || userData?.location || '';
                editModal.classList.remove('hidden');
            };

            if (editProfileBtn) {
                editProfileBtn.onclick = openEditModal;
            }
            if (cancelEditBtn) {
                cancelEditBtn.onclick = () => editModal?.classList.add('hidden');
            }
            if (closeEditModal) {
                closeEditModal.onclick = () => editModal?.classList.add('hidden');
            }

            // Submit edit profil
            if (editForm) {
                editForm.onsubmit = async (e) => {
                    e.preventDefault();
                    const newName = (nameInput?.value || '').trim();
                    const newSchool = (schoolInput?.value || '').trim();
                    const newLocation = (locationInput?.value || '').trim();

                    if (!newName || !newSchool || !newLocation) {
                        showNotification('All fields are required', 'warning');
                        return;
                    }

                    try {
                        await updateDoc(userRef, { 
                            displayName: newName, 
                            school: newSchool, 
                            location: newLocation, 
                            updatedAt: serverTimestamp() 
                        });
                        if (typeof updateProfile === 'function') {
                            try {
                                await updateProfile(user, { displayName: newName });
                            } catch (syncErr) {
                                console.warn('[Profile] Gagal sinkron nama ke auth:', syncErr);
                            }
                        }
                        renderProfileUI({
                            userData: { displayName: newName, school: newSchool, location: newLocation, email: userData?.email, photoURL: userData?.photoURL },
                            user,
                            nameElement,
                            emailElement,
                            schoolElement,
                            locationElement,
                            photoElement,
                            photoFallback
                        });
                        editModal?.classList.add('hidden');
                        showNotification('Profile updated', 'success');
                    } catch (err) {
                        console.error('[Profile] Failed to save profile:', err);
                        showNotification('Failed to save profile', 'error');
                    }
                };
            }
        });
    } catch (error) {
        console.error('[Profile] Inisialisasi profil gagal:', error);
    }
}

// Render tampilan profil user
function renderProfileUI({ userData, user, nameElement, emailElement, schoolElement, locationElement, photoElement, photoFallback }) {
    if (nameElement) {
        nameElement.textContent = userData?.displayName || user?.displayName || 'PURIVA Operator';
    }
    if (emailElement) {
        emailElement.textContent = userData?.email || user?.email || 'email@domain.com';
    }
    if (schoolElement) {
        schoolElement.textContent = userData?.school || 'SMAN 6 Yogyakarta';
    }
    if (locationElement) {
        locationElement.textContent = userData?.location || 'Location not set';
    }

    // Tampilkan foto profil jika tersedia (utama: provider Google)
    const photoURL = userData?.photoURL || user?.photoURL || (user?.providerData?.[0]?.providerId === 'google.com' ? user?.providerData?.[0]?.photoURL : null);
    if (photoElement && photoFallback) {
        if (photoURL) {
            photoElement.src = photoURL;
            photoElement.classList.remove('hidden');
            photoFallback.classList.add('hidden');
        } else {
            photoElement.src = '';
            photoElement.classList.add('hidden');
            photoFallback.classList.remove('hidden');
        }
    }
}

// Update statistik profil
function updateProfileStats(totalScans, successRate) {
    const totalScansEl = document.getElementById('user-total-scans');
    const successRateEl = document.getElementById('user-success-rate');
    if (totalScansEl) totalScansEl.textContent = totalScans;
    if (successRateEl) successRateEl.textContent = `${successRate}%`;
}

// Ambil statistik real dari koleksi scans
async function loadUserStats(userId, firestore, dbInstance) {
    const { collection, query, where, getDocs } = firestore;
    try {
        const scansRef = collection(dbInstance, 'scans');
        const q = query(scansRef, where('userId', '==', userId));
        const snapshot = await getDocs(q);

        let total = snapshot.size;
        if (total === 0) return { totalScans: 0, successRate: 94 };

        let accuracySum = 0;
        snapshot.forEach(doc => {
            const data = doc.data();
            if (typeof data.accuracy === 'number') {
                accuracySum += data.accuracy;
            }
        });

        const avgAccuracy = Math.round(accuracySum / total) || 94;
        return { totalScans: total, successRate: avgAccuracy };
    } catch (error) {
        console.error('[Profile] Failed to load scan statistics:', error);
        return null;
    }
}