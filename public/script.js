// API Configuration
const API_BASE_URL = 'http://localhost:8080/api/v1';

// Global variables
let selectedFile = null;
let currentEmail = null;

// DOM Elements
const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const fileName = document.getElementById('fileName');
const fileSize = document.getElementById('fileSize');
const scanBtn = document.getElementById('scanBtn');
const resultsSection = document.getElementById('resultsSection');
const errorSection = document.getElementById('errorSection');
const errorMessage = document.getElementById('errorMessage');

// Initialize event listeners
document.addEventListener('DOMContentLoaded', function() {
    initializeEventListeners();
});

function initializeEventListeners() {
    // File input change
    fileInput.addEventListener('change', handleFileSelect);
    
    // Drag and drop
    uploadArea.addEventListener('dragover', handleDragOver);
    uploadArea.addEventListener('dragleave', handleDragLeave);
    uploadArea.addEventListener('drop', handleDrop);
    
    // Click to upload
    uploadArea.addEventListener('click', () => fileInput.click());
}

// File handling functions
function handleFileSelect(event) {
    const file = event.target.files[0];
    if (file) {
        processFile(file);
    }
}

function handleDragOver(event) {
    event.preventDefault();
    uploadArea.classList.add('drag-over');
}

function handleDragLeave(event) {
    event.preventDefault();
    uploadArea.classList.remove('drag-over');
}

function handleDrop(event) {
    event.preventDefault();
    uploadArea.classList.remove('drag-over');
    
    const files = event.dataTransfer.files;
    if (files.length > 0) {
        processFile(files[0]);
    }
}

function processFile(file) {
    // Validate file type
    if (file.type !== 'application/pdf') {
        showError('Please select a PDF file.');
        return;
    }
    
    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
        showError('File size must be less than 5MB.');
        return;
    }
    
    selectedFile = file;
    displayFileInfo(file);
}

function displayFileInfo(file) {
    fileName.textContent = file.name;
    fileSize.textContent = formatFileSize(file.size);
    fileInfo.style.display = 'block';
    uploadArea.style.display = 'none';
}

function removeFile() {
    selectedFile = null;
    fileInput.value = '';
    fileInfo.style.display = 'none';
    uploadArea.style.display = 'block';
    hideResults();
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// API functions
async function scanCV() {
    if (!selectedFile) {
        showError('Please select a file first.');
        return;
    }
    
    console.log('Starting CV scan...', {
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        fileType: selectedFile.type
    });
    
    setButtonLoading(scanBtn, true);
    hideError();
    
    try {
        const formData = new FormData();
        formData.append('cv', selectedFile);
        console.log('FormData created, sending request...');
        
        const response = await fetch(`${API_BASE_URL}/scan`, {
            method: 'POST',
            body: formData
        });
        
        const result = await response.json();
        
        if (!response.ok) {
            // Preserve server-side message; do not misclassify as connectivity
            const serverMessage = result && result.message ? result.message : 'Scan failed';
            throw new Error(serverMessage);
        }
        
        displayResults(result);
        currentEmail = result.email;
        
    } catch (error) {
        console.error('Scan error:', error);
        let errorMessage = 'Failed to scan CV. Please try again.';
        
        // Only show connectivity error for real network failures (TypeError from fetch)
        if (error && (error.name === 'TypeError' || error.message === 'Failed to fetch')) {
            errorMessage = 'Unable to connect to the server. Please check if the server is running.';
        } else if (error && typeof error.message === 'string') {
            if (error.message.toLowerCase().includes('email')) {
                errorMessage = 'No email address found in the CV. Please ensure your CV contains an email address.';
            } else {
                errorMessage = error.message;
            }
        }
        
        showError(errorMessage);
    } finally {
        setButtonLoading(scanBtn, false);
    }
}

async function rescanCV() {
    if (!currentEmail) {
        showError('No email found for rescan.');
        return;
    }
    
    setButtonLoading(document.getElementById('rescanBtn'), true);
    hideError();
    
    try {
        const response = await fetch(`${API_BASE_URL}/rescan`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email: currentEmail })
        });
        
        const result = await response.json();
        
        if (!response.ok) {
            throw new Error(result.message || 'Rescan failed');
        }
        
        displayResults(result);
        
    } catch (error) {
        showError(error.message || 'Failed to rescan CV. Please try again.');
    } finally {
        setButtonLoading(document.getElementById('rescanBtn'), false);
    }
}

// Display functions
function displayResults(data) {
    // Update contact information
    document.getElementById('resultEmail').textContent = data.email || '-';
    document.getElementById('resultName').textContent = data.extractedName || '-';
    
    // Update keywords
    const keywordsContainer = document.getElementById('keywordsContainer');
    const keywordsCount = document.getElementById('keywordsCount');
    
    if (data.matchedKeywords && data.matchedKeywords.length > 0) {
        keywordsContainer.innerHTML = data.matchedKeywords
            .map(keyword => `<span class="keyword-tag">${keyword}</span>`)
            .join('');
        keywordsCount.textContent = data.matchedKeywords.length;
    } else {
        keywordsContainer.innerHTML = '<p class="no-keywords">No keywords matched</p>';
        keywordsCount.textContent = '0';
    }
    
    // Update timestamps
    document.getElementById('scannedAt').textContent = formatTimestamp(data.scannedAt);
    document.getElementById('updatedAt').textContent = formatTimestamp(data.updatedAt);
    
    // Show results section
    resultsSection.style.display = 'block';
}

function hideResults() {
    resultsSection.style.display = 'none';
    currentEmail = null;
}

function newScan() {
    removeFile();
    hideResults();
    hideError();
}

// Utility functions
function setButtonLoading(button, loading) {
    const btnText = button.querySelector('.btn-text');
    const btnLoader = button.querySelector('.btn-loader');
    
    if (loading) {
        btnText.style.display = 'none';
        btnLoader.style.display = 'inline';
        button.disabled = true;
    } else {
        btnText.style.display = 'inline';
        btnLoader.style.display = 'none';
        button.disabled = false;
    }
}

function showError(message) {
    errorMessage.textContent = message;
    errorSection.style.display = 'block';
}

function hideError() {
    errorSection.style.display = 'none';
}

function formatTimestamp(timestamp) {
    if (!timestamp) return '-';
    try {
        return new Date(timestamp).toLocaleString();
    } catch (error) {
        return timestamp;
    }
}
