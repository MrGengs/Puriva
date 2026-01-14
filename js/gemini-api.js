// Integrasi Gemini API untuk identifikasi makanan
// Load config dari window object (harus dimuat setelah config-gemini.js)
const GEMINI_API_KEY_RUNTIME = (typeof window !== 'undefined' && window.GEMINI_CONFIG) 
    ? window.GEMINI_CONFIG.API_KEY 
    : 'AIzaSyA0xWicuSZuheqaZe9OIJ4Od4INmp-TKbU'; // Fallback jika config belum dimuat

const GEMINI_BASE_URL_RUNTIME = (typeof window !== 'undefined' && window.GEMINI_CONFIG)
    ? window.GEMINI_CONFIG.BASE_URL
    : 'https://generativelanguage.googleapis.com'; // Fallback jika config belum dimuat

// Fungsi untuk mendapatkan list model yang tersedia
async function getAvailableModels() {
    try {
        const response = await fetch(`${GEMINI_BASE_URL_RUNTIME}/v1beta/models?key=${GEMINI_API_KEY_RUNTIME}`);
        if (response.ok) {
            const data = await response.json();
            return data.models || [];
        }
    } catch (error) {
        console.error('Error fetching models:', error);
    }
    return [];
}

// Fungsi untuk mendapatkan model yang mendukung generateContent
async function getValidModel() {
    try {
        const models = await getAvailableModels();
        console.log('Available models:', models);
        
        // Cari model yang mendukung generateContent
        const validModels = models.filter(model => 
            model.supportedGenerationMethods && 
            model.supportedGenerationMethods.includes('generateContent')
        );
        
        if (validModels.length > 0) {
            // Prioritaskan model terbaru yang tersedia berdasarkan daftar user
            const preferredNames = [
                'gemini-2.5-flash',      // Stable terbaru
                'gemini-2.5-pro',        // Stable terbaru
                'gemini-2.0-flash',      // Stable
                'gemini-2.0-flash-001',  // Stable
                'gemini-flash-latest',   // Latest
                'gemini-pro-latest',     // Latest
                'gemini-2.0-flash-exp',  // Experimental
                'gemini-2.5-flash-lite'  // Lite version
            ];
            
            for (const name of preferredNames) {
                const model = validModels.find(m => m.name && m.name.includes(name));
                if (model) {
                    // Gunakan nama lengkap model (dengan prefix 'models/')
                    console.log('Using model:', model.name);
                    return model.name; // Return full name seperti 'models/gemini-2.5-flash'
                }
            }
            
            // Jika tidak ada yang cocok, gunakan yang pertama
            console.log('Using first available model:', validModels[0].name);
            return validModels[0].name;
        }
    } catch (error) {
        console.error('Error getting valid model:', error);
    }
    
    // Fallback ke model default yang tersedia
    return 'models/gemini-2.5-flash';
}

// Konversi gambar ke base64
function imageToBase64(imageFile) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const base64 = reader.result.split(',')[1];
            resolve(base64);
        };
        reader.onerror = reject;
        reader.readAsDataURL(imageFile);
    });
}

// Ambil gambar dari video stream (untuk kamera)
function captureImageFromVideo(videoElement) {
    return new Promise((resolve) => {
        const canvas = document.createElement('canvas');
        canvas.width = videoElement.videoWidth;
        canvas.height = videoElement.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(videoElement, 0, 0);
        
        canvas.toBlob((blob) => {
            const reader = new FileReader();
            reader.onload = () => {
                const base64 = reader.result.split(',')[1];
                resolve(base64);
            };
            reader.readAsDataURL(blob);
        }, 'image/jpeg', 0.8);
    });
}

// Panggil Gemini API untuk identifikasi makanan
async function identifyFoodWithGemini(imageBase64, mimeType = 'image/jpeg') {
    try {
        showNotification('Identifying food with AI Gemini...', 'info');
        
        const prompt = `Analyze this food image carefully and identify ALL food types visible. 

MUST return response ONLY in valid JSON format, without any additional text before or after JSON:

{
    "foods": [
        {
            "name": "food name in English",
            "type": "carbohydrate|protein|vegetable|fruit|other",
            "confidence": number 0-100,
            "detectedAs": "brief food description"
        }
    ],
    "accuracy": number 0-100
}

Example:
{
    "foods": [
        {
            "name": "White Rice",
            "type": "carbohydrate",
            "confidence": 95,
            "detectedAs": "White Rice"
        },
        {
            "name": "Fried Chicken",
            "type": "protein",
            "confidence": 92,
            "detectedAs": "Fried Chicken"
        }
    ],
    "accuracy": 89
}

IMPORTANT: 
- Return only JSON, no markdown, no explanation
- Identify all foods visible in the image
- Provide realistic confidence scores based on image clarity
- Use English for food names`;

        // Dapatkan model yang valid terlebih dahulu
        let modelName = await getValidModel();
        
        if (!modelName) {
            // Jika tidak bisa mendapatkan model, gunakan default yang tersedia
            console.warn('Could not fetch available models, using default');
            modelName = 'models/gemini-2.5-flash';
        }
        
        // Pastikan format model name benar (harus dengan prefix 'models/')
        if (!modelName.startsWith('models/')) {
            modelName = `models/${modelName}`;
        }
        
        // Buat endpoint dengan model yang valid - gunakan v1beta untuk kompatibilitas
        const endpoint = `${GEMINI_BASE_URL_RUNTIME}/v1beta/${modelName}:generateContent`;
        console.log('Using endpoint:', endpoint);
        
        let response;
        let lastError;
        
        try {
            response = await fetch(`${endpoint}?key=${GEMINI_API_KEY_RUNTIME}`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        contents: [{
                            parts: [
                                { text: prompt },
                                {
                                    inline_data: {
                                        mime_type: mimeType,
                                        data: imageBase64
                                    }
                                }
                            ]
                        }],
                        generationConfig: {
                            temperature: 0.4,
                            topK: 32,
                            topP: 1,
                            maxOutputTokens: 2048,
                        }
                    })
                });

            if (!response.ok) {
                const errorText = await response.text();
                console.error(`API call failed:`, errorText);
                lastError = { status: response.status, statusText: response.statusText, errorText };
                response = null;
            }
        } catch (err) {
            console.error(`Error calling API:`, err);
            lastError = err;
            response = null;
        }

        if (!response || !response.ok) {
            // Jika gagal dengan model yang didapat, coba dengan model default
            if (modelName && !modelName.includes('gemini-pro')) {
                console.log('Trying fallback with gemini-pro');
                const fallbackEndpoint = `${GEMINI_BASE_URL_RUNTIME}/v1beta/models/gemini-pro:generateContent`;
                try {
                    response = await fetch(`${fallbackEndpoint}?key=${GEMINI_API_KEY_RUNTIME}`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            contents: [{
                                parts: [
                                    { text: prompt },
                                    {
                                        inline_data: {
                                            mime_type: mimeType,
                                            data: imageBase64
                                        }
                                    }
                                ]
                            }],
                            generationConfig: {
                                temperature: 0.4,
                                topK: 32,
                                topP: 1,
                                maxOutputTokens: 2048,
                            }
                        })
                    });
                    
                    if (response.ok) {
                        console.log('Success with fallback endpoint');
                    }
                } catch (fallbackErr) {
                    console.error('Fallback also failed:', fallbackErr);
                }
            }
            
            if (!response || !response.ok) {
                const errorMsg = lastError ? 
                    `API Error: ${lastError.status || 'Unknown'} ${lastError.statusText || lastError.message || 'Unknown error'}. Model yang tersedia mungkin tidak mendukung generateContent dengan gambar.` :
                    'Semua endpoint API gagal. Pastikan API key valid dan memiliki akses ke Gemini API.';
                console.error('All endpoints failed. Last error:', lastError);
                throw new Error(errorMsg);
            }
        }

        const data = await response.json();
        console.log('Gemini API Response:', data);
        
        // Parse respons dari Gemini
        if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
            throw new Error('Format respons API tidak valid');
        }
        
        const textResponse = data.candidates[0].content.parts[0].text;
        console.log('Gemini Text Response:', textResponse);
        
        // Bersihkan respons dari markdown code blocks jika ada
        let cleanedResponse = textResponse.trim();
        cleanedResponse = cleanedResponse.replace(/```json\n?/g, '');
        cleanedResponse = cleanedResponse.replace(/```\n?/g, '');
        cleanedResponse = cleanedResponse.trim();
        
        // Coba ekstrak JSON dari respons
        let foodData;
        try {
            // Cari JSON object di dalam respons
            const jsonMatch = cleanedResponse.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                foodData = JSON.parse(jsonMatch[0]);
            } else {
                // Coba parse langsung
                foodData = JSON.parse(cleanedResponse);
            }
            
            // Validate data structure
            if (!foodData.foods || !Array.isArray(foodData.foods) || foodData.foods.length === 0) {
                throw new Error('Invalid or empty food data');
            }
            
            console.log('Parsed Food Data:', foodData);
            
        } catch (parseError) {
            console.error('Error parsing JSON:', parseError);
            console.error('Raw response:', textResponse);
            throw new Error('Failed to parse AI response. Response: ' + textResponse.substring(0, 200));
        }

        // Konversi ke format yang diharapkan aplikasi
        const foods = foodData.foods.map((food, index) => {
            const foodType = food.type || 'other';
            const foodConfig = getFoodConfig(food.name, foodType);
            
            return {
                id: index + 1,
                name: food.name || 'Unknown Food',
                type: foodType,
                detectedAs: food.detectedAs || food.name,
                confidence: Math.max(0, Math.min(100, Math.round(food.confidence || 85))),
                uvDuration: foodConfig.uvDuration,
                icon: foodConfig.icon,
                color: foodConfig.color,
                note: foodConfig.note
            };
        });

        const accuracy = Math.max(0, Math.min(100, Math.round(foodData.accuracy || 89)));
        
        console.log('Final processed data:', { foods, accuracy });
        
        return {
            foods: foods,
            accuracy: accuracy,
            isRealData: true // Flag untuk menandai data real
        };
        
    } catch (error) {
        console.error('Error calling Gemini API:', error);
        console.error('Error details:', {
            message: error.message,
            stack: error.stack
        });
        
        // Only use fallback if really needed
        showNotification('Error: ' + error.message + '. Please try again or use demo mode.', 'error');
        
        // Throw error agar caller tahu bahwa API gagal
        throw error;
    }
}

// Konfigurasi makanan berdasarkan jenis
function getFoodConfig(foodName, foodType) {
    const name = foodName.toLowerCase();
    
    // Mapping berdasarkan nama makanan
    if (name.includes('nasi') || name.includes('rice')) {
        return { uvDuration: 10, icon: 'bread-slice', color: 'yellow', note: 'Carbohydrate - Short UV' };
    }
    if (name.includes('ayam') || name.includes('chicken') || name.includes('daging') || name.includes('meat')) {
        return { uvDuration: 18, icon: 'drumstick-bite', color: 'green', note: 'Protein - Long UV' };
    }
    if (name.includes('sayur') || name.includes('vegetable') || name.includes('bayam') || name.includes('kangkung')) {
        return { uvDuration: 12, icon: 'carrot', color: 'orange', note: 'Vegetable - Medium UV' };
    }
    if (name.includes('tempe') || name.includes('tahu') || name.includes('tofu')) {
        return { uvDuration: 15, icon: 'egg', color: 'purple', note: 'Plant Protein - Medium UV' };
    }
    if (name.includes('buah') || name.includes('fruit')) {
        return { uvDuration: 8, icon: 'apple-alt', color: 'red', note: 'Fruit - Short UV' };
    }
    
    // Default based on type
    switch(foodType) {
        case 'carbohydrate':
            return { uvDuration: 10, icon: 'bread-slice', color: 'yellow', note: 'Carbohydrate - Short UV' };
        case 'protein':
            return { uvDuration: 18, icon: 'drumstick-bite', color: 'green', note: 'Protein - Long UV' };
        case 'vegetable':
            return { uvDuration: 12, icon: 'carrot', color: 'orange', note: 'Vegetable - Medium UV' };
        case 'fruit':
            return { uvDuration: 8, icon: 'apple-alt', color: 'red', note: 'Fruit - Short UV' };
        default:
            return { uvDuration: 15, icon: 'utensils', color: 'blue', note: 'Food - Medium UV' };
    }
}

// Data default jika API gagal
function getDefaultFoodData() {
    return {
        foods: [
            { 
                id: 1, 
                name: 'Detected Food', 
                type: 'other', 
                detectedAs: 'Food',
                confidence: 85,
                uvDuration: 15,
                icon: 'utensils',
                color: 'blue',
                note: 'Food - Medium UV'
            }
        ],
        accuracy: 85
    };
}

