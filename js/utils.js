// Utility functions untuk aplikasi PURIVA

// Format tanggal dan waktu
function updateDateTime() {
    const now = new Date();
    
    // Format date: Day, DD Month YYYY
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 
                    'July', 'August', 'September', 'October', 'November', 'December'];
    
    const dayName = days[now.getDay()];
    const date = now.getDate();
    const monthName = months[now.getMonth()];
    const year = now.getFullYear();
    
    // Format waktu: HH:MM:SS
    const hours = now.getHours().toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const seconds = now.getSeconds().toString().padStart(2, '0');
    
    // Update elemen jika ada
    const dateElement = document.getElementById('current-date');
    const timeElement = document.getElementById('current-time');
    
    if (dateElement) {
        dateElement.textContent = `${dayName}, ${date} ${monthName} ${year}`;
    }
    
    if (timeElement) {
        timeElement.textContent = `${hours}:${minutes}:${seconds}`;
    }
}

// Load menu hari ini untuk dashboard (hanya 3 item)
function loadTodayMenu() {
    const menuContainer = document.getElementById('today-menu-list');
    if (!menuContainer) return;
    
    const todayMenu = [
        { name: 'Nasi Putih', type: 'Karbohidrat', status: 'ready', icon: 'utensils', color: 'blue' },
        { name: 'Ayam Goreng', type: 'Protein', status: 'processed', icon: 'utensils', color: 'blue' },
        { name: 'Sayur Bayam', type: 'Sayuran', status: 'pending', icon: 'utensils', color: 'blue' }
    ];
    
    menuContainer.innerHTML = '';
    
    todayMenu.forEach(menu => {
        let statusText, statusColor, statusIcon;
        
        switch(menu.status) {
            case 'ready':
                statusText = 'Ready';
                statusColor = 'green';
                statusIcon = 'check-circle';
                break;
            case 'processed':
                statusText = 'Completed';
                statusColor = 'blue';
                statusIcon = 'check-double';
                break;
            case 'pending':
                statusText = 'Waiting';
                statusColor = 'yellow';
                statusIcon = 'clock';
                break;
            default:
                statusText = 'Unknown';
                statusColor = 'gray';
                statusIcon = 'question-circle';
        }
        
        const menuElement = document.createElement('div');
        menuElement.className = 'flex justify-between items-center p-3 border-b border-gray-100 last:border-b-0';
        menuElement.innerHTML = `
            <div class="flex items-center">
                <div class="bg-blue-100 p-2 rounded-lg mr-3">
                    <i class="fas fa-utensils text-blue-600"></i>
                </div>
                <div>
                    <h3 class="font-medium text-gray-800">${menu.name}</h3>
                    <p class="text-xs text-gray-600">${menu.type}</p>
                </div>
            </div>
            <div class="flex items-center">
                <i class="fas fa-${statusIcon} text-${statusColor}-500 mr-1"></i>
                <span class="text-xs font-medium text-${statusColor}-600">${statusText}</span>
            </div>
        `;
        
        menuContainer.appendChild(menuElement);
    });
}

// Load menu lengkap untuk halaman menu dari Firestore
// Load menu dari Firebase (HANYA Firebase, tidak localStorage)
async function loadFullMenus() {
    const todayMenuContainer = document.getElementById('menu-today-full');
    const yesterdayMenuContainer = document.getElementById('menu-yesterday-full');
    
    if (!todayMenuContainer || !yesterdayMenuContainer) return;
    
    // Show loading
    todayMenuContainer.innerHTML = '<div class="p-4 text-center text-gray-500">Loading...</div>';
    yesterdayMenuContainer.innerHTML = '<div class="p-4 text-center text-gray-500">Loading...</div>';
    
    // Tunggu Firebase siap dengan retry mechanism
    let authInstance = window.firebaseAuth;
    let dbInstance = window.firebaseDb;
    
    // Retry jika Firebase belum siap (HANYA Firebase, tidak fallback ke localStorage)
    if (!authInstance || !dbInstance) {
        console.log('⏳ [Menu] Waiting for Firebase to initialize...');
        let retryCount = 0;
        const maxRetries = 10;
        const retryInterval = setInterval(() => {
            retryCount++;
            authInstance = window.firebaseAuth;
            dbInstance = window.firebaseDb;
            
            if ((authInstance && dbInstance) || retryCount >= maxRetries) {
                clearInterval(retryInterval);
                if (!authInstance || !dbInstance) {
                    console.warn('⚠️ [Menu] Firebase not available after retries');
                    todayMenuContainer.innerHTML = '<div class="p-4 text-center text-red-500">Firebase not available. Please refresh the page.</div>';
                    yesterdayMenuContainer.innerHTML = '<div class="p-4 text-center text-red-500">Firebase not available. Please refresh the page.</div>';
                    return;
                }
                // Firebase sudah siap, lanjutkan
                console.log('✅ [Menu] Firebase ready, loading menu data');
                loadFullMenusData(authInstance, dbInstance, todayMenuContainer, yesterdayMenuContainer);
            }
        }, 500);
        return;
    }
    
    // Cek user authentication
    if (!authInstance.currentUser) {
        console.warn('⚠️ [Menu] User not authenticated');
        todayMenuContainer.innerHTML = '<div class="p-4 text-center text-gray-500">Please login to view menu</div>';
        yesterdayMenuContainer.innerHTML = '<div class="p-4 text-center text-gray-500">Please login to view menu</div>';
        return;
    }
    
    // Load data real dari Firebase (HANYA Firebase)
    console.log('✅ [Menu] Loading menu data from Firebase');
    await loadFullMenusData(authInstance, dbInstance, todayMenuContainer, yesterdayMenuContainer);
}

// Fungsi untuk load data real dari Firebase (HANYA Firebase, tidak localStorage)
async function loadFullMenusData(authInstance, dbInstance, todayMenuContainer, yesterdayMenuContainer) {
    
    try {
        const firestore = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
        const { collection, query, where, getDocs, orderBy, Timestamp } = firestore;
        
        const user = authInstance.currentUser;
        if (!user) {
            console.warn('⚠️ [Menu] User not authenticated');
            todayMenuContainer.innerHTML = '<div class="p-4 text-center text-gray-500">Please login to view menu</div>';
            yesterdayMenuContainer.innerHTML = '<div class="p-4 text-center text-gray-500">Please login to view menu</div>';
            return;
        }
        
        console.log('✅ [Menu] Loading menu from Firebase for user:', user.uid);
        
        // Ambil tanggal hari ini (mulai dari 00:01:00 untuk konsistensi dengan batch ID)
        // Batch ID reset setelah 00:01, jadi hari dimulai dari 00:01:00
        const now = new Date();
        const today = new Date(now);
        today.setHours(0, 1, 0, 0); // 00:01:00
        
        // Jika sekarang masih sebelum 00:01, gunakan periode hari kemarin
        let todayStart, tomorrowStart, yesterdayStart;
        if (now.getHours() === 0 && now.getMinutes() < 1) {
            // Masih sebelum 00:01, gunakan periode hari kemarin
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            yesterdayStart = Timestamp.fromDate(yesterday);
            todayStart = Timestamp.fromDate(today);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrowStart = Timestamp.fromDate(tomorrow);
        } else {
            // Sudah setelah 00:01, gunakan periode hari ini
            todayStart = Timestamp.fromDate(today);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrowStart = Timestamp.fromDate(tomorrow);
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            yesterdayStart = Timestamp.fromDate(yesterday);
        }
        
        // Query scans hari ini
        const scansRef = collection(dbInstance, 'users', user.uid, 'scans');
        
        let todaySnapshot, yesterdaySnapshot;
        
        // Query hari ini dengan error handling
        console.log('🔍 [Menu] Querying today menu from Firebase...', {
            todayStart: todayStart.toDate(),
            tomorrowStart: tomorrowStart.toDate()
        });
        
        try {
            const todayQuery = query(
                scansRef,
                where('createdAt', '>=', todayStart),
                where('createdAt', '<', tomorrowStart),
                orderBy('createdAt', 'desc')
            );
            todaySnapshot = await getDocs(todayQuery);
            console.log('✅ [Menu] Today menu loaded:', todaySnapshot.size, 'items');
        } catch (error) {
            console.warn('⚠️ [Menu] Error querying today menu with orderBy, trying without orderBy:', error);
            // Jika query gagal (mungkin karena index), coba tanpa orderBy
            try {
                const todayQuery2 = query(
                    scansRef,
                    where('createdAt', '>=', todayStart),
                    where('createdAt', '<', tomorrowStart)
                );
                const snapshot = await getDocs(todayQuery2);
                console.log('✅ [Menu] Today menu loaded (without orderBy):', snapshot.size, 'items');
                // Sort manual
                const docs = snapshot.docs.sort((a, b) => {
                    const aTime = a.data().createdAt?.toDate ? a.data().createdAt.toDate() : new Date(0);
                    const bTime = b.data().createdAt?.toDate ? b.data().createdAt.toDate() : new Date(0);
                    return bTime - aTime; // Descending
                });
                todaySnapshot = { docs: docs, empty: docs.length === 0 };
            } catch (error2) {
                console.error('❌ [Menu] Error loading today menu:', error2);
                // Coba query semua scans tanpa filter tanggal
                try {
                    const allScansQuery = query(scansRef);
                    const allScans = await getDocs(allScansQuery);
                    console.log('📊 [Menu] Total scans in database:', allScans.size);
                    
                    // Filter manual berdasarkan tanggal
                    const filteredDocs = allScans.docs.filter(doc => {
                        const data = doc.data();
                        const createdAt = data.createdAt?.toDate ? data.createdAt.toDate() : null;
                        if (!createdAt) return false;
                        return createdAt >= todayStart.toDate() && createdAt < tomorrowStart.toDate();
                    });
                    
                    console.log('✅ [Menu] Today menu filtered:', filteredDocs.length, 'items');
                    todaySnapshot = { docs: filteredDocs, empty: filteredDocs.length === 0 };
                } catch (error3) {
                    console.error('❌ [Menu] Complete failure loading today menu:', error3);
                    todaySnapshot = { docs: [], empty: true };
                }
            }
        }
        
        // Query kemarin dengan error handling
        console.log('🔍 [Menu] Querying yesterday menu from Firebase...', {
            yesterdayStart: yesterdayStart.toDate(),
            todayStart: todayStart.toDate()
        });
        
        try {
            const yesterdayQuery = query(
                scansRef,
                where('createdAt', '>=', yesterdayStart),
                where('createdAt', '<', todayStart),
                orderBy('createdAt', 'desc')
            );
            yesterdaySnapshot = await getDocs(yesterdayQuery);
            console.log('✅ [Menu] Yesterday menu loaded:', yesterdaySnapshot.size, 'items');
        } catch (error) {
            console.warn('⚠️ [Menu] Error querying yesterday menu with orderBy, trying without orderBy:', error);
            // Jika query gagal (mungkin karena index), coba tanpa orderBy
            try {
                const yesterdayQuery2 = query(
                    scansRef,
                    where('createdAt', '>=', yesterdayStart),
                    where('createdAt', '<', todayStart)
                );
                const snapshot = await getDocs(yesterdayQuery2);
                console.log('✅ [Menu] Yesterday menu loaded (without orderBy):', snapshot.size, 'items');
                // Sort manual
                const docs = snapshot.docs.sort((a, b) => {
                    const aTime = a.data().createdAt?.toDate ? a.data().createdAt.toDate() : new Date(0);
                    const bTime = b.data().createdAt?.toDate ? b.data().createdAt.toDate() : new Date(0);
                    return bTime - aTime; // Descending
                });
                yesterdaySnapshot = { docs: docs, empty: docs.length === 0 };
            } catch (error2) {
                console.error('❌ [Menu] Error loading yesterday menu:', error2);
                // Coba query semua scans tanpa filter tanggal
                try {
                    const allScansQuery = query(scansRef);
                    const allScans = await getDocs(allScansQuery);
                    
                    // Filter manual berdasarkan tanggal
                    const filteredDocs = allScans.docs.filter(doc => {
                        const data = doc.data();
                        const createdAt = data.createdAt?.toDate ? data.createdAt.toDate() : null;
                        if (!createdAt) return false;
                        return createdAt >= yesterdayStart.toDate() && createdAt < todayStart.toDate();
                    });
                    
                    console.log('✅ [Menu] Yesterday menu filtered:', filteredDocs.length, 'items');
                    yesterdaySnapshot = { docs: filteredDocs, empty: filteredDocs.length === 0 };
                } catch (error3) {
                    console.error('❌ [Menu] Complete failure loading yesterday menu:', error3);
                    yesterdaySnapshot = { docs: [], empty: true };
                }
            }
        }
        
        // Process menu hari ini - Tampilkan SEMUA menu dengan status ready, processing, atau completed
        const todayMenu = [];
        if (todaySnapshot && !todaySnapshot.empty) {
            const docs = todaySnapshot.docs || [];
            console.log('📋 [Menu] Processing', docs.length, 'today menu items from Firebase');
            
            docs.forEach(doc => {
                const data = doc.data();
                const status = data.status || 'ready';
                
                // Tampilkan semua menu dengan status ready, processing, atau completed
                
                const createdAt = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
                // Gunakan scanTimeString jika ada, jika tidak format dari createdAt
                const time = data.scanTimeString || createdAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
                
                // Ambil type dari detectedFoods (bisa multiple types)
                const foodTypes = data.detectedFoods?.map(f => f.type) || [];
                const primaryType = foodTypes[0] || 'other';
                const allTypes = [...new Set(foodTypes)]; // Unique types
                
                // Format type untuk display (capitalize first letter)
                const typeMap = {
                    'carbohydrate': 'Carbohydrate',
                    'protein': 'Protein',
                    'vegetable': 'Vegetable',
                    'fruit': 'Fruit',
                    'other': 'Other'
                };
                const typeDisplay = typeMap[primaryType] || primaryType.charAt(0).toUpperCase() + primaryType.slice(1);
                
                const menuItem = {
                    name: data.name || 'Scan Result',
                    type: typeDisplay, // Type untuk display
                    typeRaw: primaryType, // Type raw untuk sorting
                    allTypes: allTypes, // Semua types
                    status: status, // Status: ready, processing, atau completed
                    time: time,
                    batch: data.scanBatchId || data.batchId || 'N/A', // Gunakan scanBatchId (MBG-001) atau batchId
                    scanId: doc.id,
                    recommendedTime: data.recommendedTime || 15,
                    fanCoolingNeeded: data.fanCoolingNeeded || false,
                    detectedFoods: data.detectedFoods || []
                };
                
                console.log('✅ [Menu] Menu item:', menuItem.name, 'Batch:', menuItem.batch, 'Status:', menuItem.status);
                todayMenu.push(menuItem);
            });
        } else {
            console.log('ℹ️ [Menu] No menu items found for today');
        }
        
        // Process menu kemarin - Tampilkan SEMUA menu dengan status ready, processing, atau completed
        const yesterdayMenu = [];
        if (yesterdaySnapshot && !yesterdaySnapshot.empty) {
            const docs = yesterdaySnapshot.docs || [];
            console.log('📋 [Menu] Processing', docs.length, 'yesterday menu items from Firebase');
            
            docs.forEach(doc => {
                const data = doc.data();
                const status = data.status || 'ready';
                
                // Tampilkan semua menu dengan status ready, processing, atau completed
                
                const createdAt = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
                // Gunakan scanTimeString jika ada, jika tidak format dari createdAt
                const time = data.scanTimeString || createdAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
                
                // Ambil type dari detectedFoods (bisa multiple types)
                const foodTypes2 = data.detectedFoods?.map(f => f.type) || [];
                const primaryType2 = foodTypes2[0] || 'other';
                const allTypes2 = [...new Set(foodTypes2)]; // Unique types
                
                // Format type untuk display (capitalize first letter)
                const typeMap2 = {
                    'carbohydrate': 'Carbohydrate',
                    'protein': 'Protein',
                    'vegetable': 'Vegetable',
                    'fruit': 'Fruit',
                    'other': 'Other'
                };
                const typeDisplay2 = typeMap2[primaryType2] || primaryType2.charAt(0).toUpperCase() + primaryType2.slice(1);
                
                const menuItem = {
                    name: data.name || 'Scan Result',
                    type: typeDisplay2, // Type untuk display
                    typeRaw: primaryType2, // Type raw untuk sorting
                    allTypes: allTypes2,
                    status: status, // Status: ready, processing, atau completed
                    time: time,
                    batch: data.scanBatchId || data.batchId || 'N/A', // Gunakan scanBatchId (MBG-001) atau batchId
                    scanId: doc.id,
                    recommendedTime: data.recommendedTime || 15,
                    fanCoolingNeeded: data.fanCoolingNeeded || false,
                    detectedFoods: data.detectedFoods || []
                };
                
                console.log('✅ [Menu] Yesterday menu item:', menuItem.name, 'Batch:', menuItem.batch, 'Status:', menuItem.status);
                yesterdayMenu.push(menuItem);
            });
        } else {
            console.log('ℹ️ [Menu] No menu items found for yesterday');
        }
        
        // Update title dengan tanggal yang benar
        const todayTitle = document.getElementById('today-menu-title');
        const yesterdayTitle = document.getElementById('yesterday-menu-title');
        if (todayTitle) {
            const today = new Date();
            const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
            const months = ['January', 'February', 'March', 'April', 'May', 'June', 
                           'July', 'August', 'September', 'October', 'November', 'December'];
            const dayName = days[today.getDay()];
            const date = today.getDate();
            const monthName = months[today.getMonth()];
            const year = today.getFullYear();
            todayTitle.textContent = `Today's Menu (${dayName}, ${monthName} ${date}, ${year})`;
        }
        if (yesterdayTitle) {
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
            const months = ['January', 'February', 'March', 'April', 'May', 'June', 
                           'July', 'August', 'September', 'October', 'November', 'December'];
            const dayName = days[yesterday.getDay()];
            const date = yesterday.getDate();
            const monthName = months[yesterday.getMonth()];
            const year = yesterday.getFullYear();
            yesterdayTitle.textContent = `Yesterday's Menu (${dayName}, ${monthName} ${date}, ${year})`;
        }
        
        // Render menu hari ini (semua status: ready, processing, completed)
        todayMenuContainer.innerHTML = '';
        if (todayMenu.length === 0) {
            todayMenuContainer.innerHTML = '<div class="p-4 text-center text-gray-500">No menu items today</div>';
        } else {
            // Sort by time (oldest first)
            todayMenu.sort((a, b) => {
                const timeA = a.time.split(':').map(Number);
                const timeB = b.time.split(':').map(Number);
                if (timeA[0] !== timeB[0]) return timeA[0] - timeB[0];
                return timeA[1] - timeB[1];
            });
            
            todayMenu.forEach(menu => {
                const menuElement = createMenuItem(menu);
                todayMenuContainer.appendChild(menuElement);
            });
        }
        
        // Render menu kemarin (semua status: ready, processing, completed)
        yesterdayMenuContainer.innerHTML = '';
        if (yesterdayMenu.length === 0) {
            yesterdayMenuContainer.innerHTML = '<div class="p-4 text-center text-gray-500">No menu items yesterday</div>';
        } else {
            // Sort by time (oldest first)
            yesterdayMenu.sort((a, b) => {
                const timeA = a.time.split(':').map(Number);
                const timeB = b.time.split(':').map(Number);
                if (timeA[0] !== timeB[0]) return timeA[0] - timeB[0];
                return timeA[1] - timeB[1];
            });
            
            yesterdayMenu.forEach(menu => {
                const menuElement = createMenuItem(menu);
                yesterdayMenuContainer.appendChild(menuElement);
            });
        }
        
    } catch (error) {
        console.error('❌ [Menu] Error loading full menus from Firebase:', error);
        // HANYA menggunakan Firebase - jika error, tampilkan error (tidak menggunakan localStorage atau fallback)
        todayMenuContainer.innerHTML = `
            <div class="p-4 text-center">
                <div class="text-red-500 mb-2">
                    <i class="fas fa-exclamation-triangle text-2xl mb-2"></i>
                    <p class="font-medium">Error loading menu data from Firebase</p>
                    <p class="text-sm text-gray-600 mt-1">${error.message || 'Failed to load from Firebase'}</p>
                </div>
                <button onclick="loadFullMenus()" class="mt-3 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm">
                    <i class="fas fa-redo mr-2"></i>Retry
                </button>
            </div>
        `;
        yesterdayMenuContainer.innerHTML = `
            <div class="p-4 text-center">
                <div class="text-red-500 mb-2">
                    <i class="fas fa-exclamation-triangle text-2xl mb-2"></i>
                    <p class="font-medium">Error loading menu data from Firebase</p>
                    <p class="text-sm text-gray-600 mt-1">${error.message || 'Failed to load from Firebase'}</p>
                </div>
                <button onclick="loadFullMenus()" class="mt-3 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm">
                    <i class="fas fa-redo mr-2"></i>Retry
                </button>
            </div>
        `;
    }
}

// Fungsi fallback TIDAK DIGUNAKAN - HANYA menggunakan Firebase
// Fungsi ini dihapus karena kita hanya menggunakan Firebase, tidak ada fallback
// Jika Firebase tidak tersedia, tampilkan error message dengan tombol retry di loadFullMenusData()

// Helper untuk membuat item menu
function createMenuItem(menu) {
    let statusText, statusColor, statusIcon;
    
    switch(menu.status) {
        case 'ready':
            statusText = 'Ready';
            statusColor = 'green';
            statusIcon = 'check-circle';
            break;
        case 'processing':
            statusText = 'Processing';
            statusColor = 'yellow';
            statusIcon = 'spinner';
            break;
        case 'completed':
        case 'processed':
            statusText = 'Completed';
            statusColor = 'blue';
            statusIcon = 'check-double';
            break;
        case 'pending':
            statusText = 'Waiting';
            statusColor = 'yellow';
            statusIcon = 'clock';
            break;
        default:
            statusText = 'Unknown';
            statusColor = 'gray';
            statusIcon = 'question-circle';
    }
    
    const menuElement = document.createElement('div');
    menuElement.className = 'flex justify-between items-center p-4 hover:bg-gray-50';
    menuElement.innerHTML = `
        <div class="flex items-center">
            <div class="bg-blue-100 p-3 rounded-lg mr-3">
                <i class="fas fa-utensils text-blue-600"></i>
            </div>
            <div>
                <h3 class="font-medium text-gray-800">${menu.name}</h3>
                <p class="text-xs text-gray-600">${menu.type} • Batch: ${menu.batch} • ${menu.time}</p>
                ${menu.fanCoolingNeeded ? '<p class="text-xs text-blue-600 mt-1"><i class="fas fa-fan mr-1"></i>Fan cooling needed</p>' : ''}
                ${menu.recommendedTime ? `<p class="text-xs text-gray-500 mt-1">UV Time: ${menu.recommendedTime} min</p>` : ''}
            </div>
        </div>
        <div class="flex items-center">
            <i class="fas fa-${statusIcon} text-${statusColor}-500 mr-1 ${menu.status === 'processing' ? 'fa-spin' : ''}"></i>
            <span class="text-xs font-medium text-${statusColor}-600">${statusText}</span>
        </div>
    `;
    
    return menuElement;
}

// Data makanan untuk simulasi scan AI
function getFoodDetectionData() {
    return [
        { 
            id: 1, 
            name: 'White Rice', 
            type: 'carbohydrate', 
            detectedAs: 'White Rice',
            confidence: 95,
            uvDuration: 10,
            icon: 'bread-slice',
            color: 'yellow',
            note: 'Carbohydrate - Short UV'
        },
        { 
            id: 2, 
            name: 'Fried Chicken', 
            type: 'protein', 
            detectedAs: 'Fried Chicken',
            confidence: 92,
            uvDuration: 18,
            icon: 'drumstick-bite',
            color: 'green',
            note: 'Protein - Long UV'
        },
        { 
            id: 3, 
            name: 'Spinach', 
            type: 'vegetable', 
            detectedAs: 'Green Vegetable',
            confidence: 88,
            uvDuration: 12,
            icon: 'carrot',
            color: 'orange',
            note: 'Vegetable - Medium UV'
        },
        { 
            id: 4, 
            name: 'Fried Tempeh', 
            type: 'protein', 
            detectedAs: 'Tempeh',
            confidence: 94,
            uvDuration: 15,
            icon: 'egg',
            color: 'purple',
            note: 'Plant Protein - Medium UV'
        }
    ];
}

// Menampilkan notifikasi
function showNotification(message, type = 'info') {
    // Cek jika notifikasi sudah ada
    if (document.querySelector('.notification')) {
        return;
    }
    
    let bgColor, icon;
    
    switch(type) {
        case 'success':
            bgColor = 'bg-green-500';
            icon = 'check-circle';
            break;
        case 'warning':
            bgColor = 'bg-yellow-500';
            icon = 'exclamation-triangle';
            break;
        case 'error':
            bgColor = 'bg-red-500';
            icon = 'times-circle';
            break;
        default:
            bgColor = 'bg-blue-500';
            icon = 'info-circle';
    }
    
    const notification = document.createElement('div');
    notification.className = `notification fixed top-4 right-4 ${bgColor} text-white p-4 rounded-xl shadow-lg z-50 max-w-sm transform transition-transform duration-300 translate-x-full`;
    notification.innerHTML = `
        <div class="flex items-center">
            <i class="fas fa-${icon} mr-3"></i>
            <span>${message}</span>
        </div>
    `;
    
    document.body.appendChild(notification);
    
    // Animasi masuk
    setTimeout(() => {
        notification.classList.remove('translate-x-full');
        notification.classList.add('translate-x-0');
    }, 10);
    
    // Hapus setelah 3 detik
    setTimeout(() => {
        notification.classList.remove('translate-x-0');
        notification.classList.add('translate-x-full');
        
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 3000);
}

// Format waktu dari menit ke menit:detik
function formatTime(minutes) {
    const mins = Math.floor(minutes);
    const secs = Math.floor((minutes - mins) * 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

// Hitung rekomendasi waktu UV berdasarkan makanan terdeteksi
function calculateUVTime(foods) {
    if (!foods || foods.length === 0) return 15; // Default 15 menit
    
    // Hitung rata-rata waktu UV berdasarkan jenis makanan
    let totalTime = 0;
    let proteinCount = 0;
    let otherCount = 0;
    
    foods.forEach(food => {
        totalTime += food.uvDuration;
        if (food.type === 'protein') {
            proteinCount++;
        } else {
            otherCount++;
        }
    });
    
    // Beri bobot lebih untuk protein
    const avgTime = totalTime / foods.length;
    
    // Tambah waktu jika ada banyak protein
    let recommendedTime = avgTime;
    if (proteinCount >= 2) {
        recommendedTime += 3;
    }
    
    // Bulatkan ke 5 menit terdekat
    recommendedTime = Math.ceil(recommendedTime / 5) * 5;
    
    // Batasi antara 5-30 menit
    return Math.min(Math.max(recommendedTime, 5), 30);
}

// Generate batch ID (format lama - untuk kompatibilitas)
function generateBatchId() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hour = String(now.getHours()).padStart(2, '0');
    const minute = String(now.getMinutes()).padStart(2, '0');
    
    return `MBG-${year}${month}${day}-${hour}${minute}`;
}

// Generate scan batch ID (MBG-001)
// Semua scan user menggunakan batch ID yang sama: MBG-001
// Tidak increment per hari - tetap MBG-001 untuk semua scan
async function generateScanBatchId(userId) {
    const dbInstance = window.firebaseDb;
    
    if (!dbInstance) {
        // Fallback jika Firebase belum siap
        return 'MBG-001';
    }

    try {
        const firestore = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
        const { collection, query, getDocs, orderBy, limit } = firestore;

        // Cek apakah user sudah pernah scan sebelumnya
        const scansRef = collection(dbInstance, 'users', userId, 'scans');
        const allScansQuery = query(
            scansRef,
            orderBy('createdAt', 'desc'),
            limit(1) // Ambil 1 scan terbaru untuk cek batch ID
        );
        
        let allScansSnapshot;
        try {
            allScansSnapshot = await getDocs(allScansQuery);
        } catch (error) {
            // Jika query gagal, mulai dari MBG-001
            console.log('✅ [Batch ID] Using MBG-001 (query failed)');
            return 'MBG-001';
        }
        
        if (allScansSnapshot.empty) {
            // Jika belum ada scan sama sekali, mulai dari MBG-001
            console.log('✅ [Batch ID] First scan - Using MBG-001');
            return 'MBG-001';
        }
        
        // Ambil batch ID dari scan terakhir
        const lastScan = allScansSnapshot.docs[0];
        const lastScanData = lastScan.data();
        const lastBatchId = lastScanData.scanBatchId;
        
        if (lastBatchId) {
            // Gunakan batch ID yang sama (MBG-001) untuk semua scan
            console.log('✅ [Batch ID] Reusing batch ID:', lastBatchId);
            return lastBatchId;
        }
        
        // Jika tidak ada batch ID, gunakan MBG-001
        console.log('✅ [Batch ID] Using MBG-001 (no batch ID found)');
        return 'MBG-001';
    } catch (error) {
        console.error('Error generating scan batch ID:', error);
        // Fallback
        return 'MBG-001';
    }
}

// Generate batch ID per hari (MBG-YYYYMMDD-0001, 0002, dst)
// Batch ID akan reset setiap hari jam 00:00
async function generateDailyBatchId(userId) {
    const dbInstance = window.firebaseDb;
    
    if (!dbInstance) {
        // Fallback jika Firebase belum siap
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `MBG-${year}${month}${day}-0001`;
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

        // Query batch hari ini untuk user ini
        const batchesRef = collection(dbInstance, 'users', userId, 'batches');
        const q = query(
            batchesRef,
            where('createdAt', '>=', todayStart),
            where('createdAt', '<', tomorrowStart)
        );
        
        const snapshot = await getDocs(q);
        const todayBatchCount = snapshot.size;
        
        // Generate batch ID dengan nomor urut hari ini
        const batchNumber = String(todayBatchCount + 1).padStart(4, '0');
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        const day = String(today.getDate()).padStart(2, '0');
        
        return `MBG-${year}${month}${day}-${batchNumber}`;
    } catch (error) {
        console.error('Error generating daily batch ID:', error);
        // Fallback
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `MBG-${year}${month}${day}-0001`;
    }
}

// Simpan data ke localStorage
function saveToLocalStorage(key, data) {
    try {
        localStorage.setItem(`puriva_${key}`, JSON.stringify(data));
        return true;
    } catch (e) {
        console.error('Failed to save to localStorage:', e);
        return false;
    }
}

// Get data from localStorage
function getFromLocalStorage(key) {
    try {
        const data = localStorage.getItem(`puriva_${key}`);
        return data ? JSON.parse(data) : null;
    } catch (e) {
        console.error('Failed to get from localStorage:', e);
        return null;
    }
}

// Data riwayat contoh
function getSampleHistory() {
    return [
        {
            id: 'MBG-20251120-1030',
            date: '20 November 2025',
            time: '10:30',
            duration: 15,
            reduction: 94,
            status: 'success',
            menus: ['White Rice', 'Fried Chicken', 'Spinach', 'Fried Tempeh'],
            logs: [
                { time: '10:30', message: 'Process started' },
                { time: '10:35', message: 'UV Lamp active' },
                { time: '10:40', message: 'Cooling fan active' },
                { time: '10:45', message: 'Process completed' }
            ],
            notes: 'Batch successfully processed with 94% bacteria reduction. All food is safe for consumption.'
        },
        {
            id: 'MBG-20251120-0900',
            date: '20 November 2025',
            time: '09:00',
            duration: 12,
            reduction: 92,
            status: 'success',
            menus: ['Red Rice', 'Grilled Fish', 'Water Spinach'],
            logs: [
                { time: '09:00', message: 'Process started' },
                { time: '09:06', message: 'UV Lamp active' },
                { time: '09:12', message: 'Process completed' }
            ],
            notes: 'Batch successfully processed with 92% bacteria reduction.'
        },
        {
            id: 'MBG-20251119-1430',
            date: '19 November 2025',
            time: '14:30',
            duration: 18,
            reduction: 95,
            status: 'success',
            menus: ['White Rice', 'Fried Chicken', 'Spinach', 'Fried Tofu', 'Banana'],
            logs: [
                { time: '14:30', message: 'Process started' },
                { time: '14:38', message: 'UV Lamp active' },
                { time: '14:48', message: 'Process completed' }
            ],
            notes: 'Large batch successfully processed with 95% bacteria reduction.'
        }
    ];
}

// Helper untuk menginisialisasi toggle switch
function initializeToggle(toggleId, dotId, statusId, statusTextId, deviceName) {
    const toggle = document.getElementById(toggleId);
    const dot = document.getElementById(dotId);
    const status = document.getElementById(statusId);
    const statusText = document.getElementById(statusTextId);
    
    if (toggle && dot && status) {
        // Set initial state
        if (toggle.checked) {
            dot.style.transform = 'translateX(1.5rem)';
            status.textContent = 'ON';
            if (statusText) {
                statusText.textContent = `${deviceName}: ON`;
                statusText.className = 'font-medium text-green-600';
            }
        } else {
            dot.style.transform = 'translateX(0)';
            status.textContent = 'OFF';
            if (statusText) {
                statusText.textContent = `${deviceName}: OFF`;
                statusText.className = 'font-medium text-red-600';
            }
        }
        
        // Add event listener
        toggle.addEventListener('change', function() {
            if (this.checked) {
                dot.style.transform = 'translateX(1.5rem)';
                status.textContent = 'ON';
                if (statusText) {
                    statusText.textContent = `${deviceName}: ON`;
                    statusText.className = 'font-medium text-green-600';
                }
                showNotification(`${deviceName} activated`, 'info');
            } else {
                dot.style.transform = 'translateX(0)';
                status.textContent = 'OFF';
                if (statusText) {
                    statusText.textContent = `${deviceName}: OFF`;
                    statusText.className = 'font-medium text-red-600';
                }
                showNotification(`${deviceName} deactivated`, 'info');
            }
        });
    }
}