from flask import Flask, request, jsonify
from flask_cors import CORS
from transformers import pipeline
import docx
import re
import os
from werkzeug.utils import secure_filename
import google.generativeai as genai
from dotenv import load_dotenv
load_dotenv()

app = Flask(__name__)
#cors allow every origin
CORS(app, 
     resources={r"/api/*": {
         "origins": "*",
         "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
         "allow_headers": ["Content-Type", "Authorization"],
         "expose_headers": ["Content-Type"],
         "supports_credentials": False
     }})
# Configure upload folder
UPLOAD_FOLDER = 'uploads'
ALLOWED_EXTENSIONS = {'txt', 'doc', 'docx'}
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB max file size

# Create uploads folder if it doesn't exist
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# Configure Gemini API
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', '')  # Set your API key in environment variable
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
    gemini_model = genai.GenerativeModel('models/gemini-2.5-pro')
else:
    print("Warning: GEMINI_API_KEY not set. Safe text generation will not be available.")
    gemini_model = None

# Load the toxicity detection model
print("Loading toxicity detection model...")
toxicity_classifier = pipeline("text-classification", 
                               model="unitary/toxic-bert",
                               top_k=None)

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def extract_text_from_file(file_path, filename):
    """Extract text from txt or docx files"""
    extension = filename.rsplit('.', 1)[1].lower()
    
    if extension == 'txt':
        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
            return f.read()
    elif extension in ['doc', 'docx']:
        try:
            doc = docx.Document(file_path)
            return '\n'.join([paragraph.text for paragraph in doc.paragraphs])
        except Exception as e:
            raise Exception(f"Error reading document: {str(e)}")
    return ""

def split_into_sentences(text):
    """Split text into sentences"""
    # Simple sentence splitter
    sentences = re.split(r'[.!?]+', text)
    sentences = [s.strip() for s in sentences if s.strip()]
    return sentences

def split_into_words(text):
    """Split text into words"""
    words = re.findall(r'\b\w+\b', text.lower())
    return words

def analyze_toxicity(text, threshold=0.5):
    """Analyze text for toxicity"""
    if not text or len(text.strip()) == 0:
        return {
            'overall_toxic': False,
            'toxic_sentences': [],
            'toxic_words': [],
            'analysis': []
        }
    
    # Analyze full text
    full_results = toxicity_classifier(text[:512])[0]  # Limit to 512 chars for model
    
    # Analyze sentences
    sentences = split_into_sentences(text)
    toxic_sentences = []
    
    for sentence in sentences:
        if len(sentence) > 10:  # Skip very short sentences
            try:
                results = toxicity_classifier(sentence[:512])[0]
                toxic_score = 0
                
                for result in results:
                    if result['label'] == 'toxic' and result['score'] > threshold:
                        toxic_score = result['score']
                        break
                
                if toxic_score > threshold:
                    toxic_sentences.append({
                        'text': sentence,
                        'score': round(toxic_score, 3)
                    })
            except:
                pass
    
    # Analyze words (check for toxic words in common toxic word list)
    words = split_into_words(text)
    toxic_words_list = []
    
    # Common toxic keywords to flag
    toxic_keywords = [
        'hate', 'stupid', 'idiot', 'dumb', 'kill', 'die', 'worst',
        'terrible', 'awful', 'disgusting', 'pathetic', 'useless'
    ]
    
    for word in set(words):
        if word in toxic_keywords:
            toxic_words_list.append({
                'word': word,
                'count': words.count(word)
            })
    
    # Overall toxicity
    overall_toxic = False
    for result in full_results:
        if result['label'] == 'toxic' and result['score'] > threshold:
            overall_toxic = True
            break
    
    return {
        'overall_toxic': overall_toxic,
        'toxic_sentences': sorted(toxic_sentences, key=lambda x: x['score'], reverse=True),
        'toxic_words': sorted(toxic_words_list, key=lambda x: x['count'], reverse=True),
        'analysis': full_results,
        'total_sentences': len(sentences),
        'toxic_sentence_count': len(toxic_sentences)
    }

@app.route('/api/analyze', methods=['POST'])
def analyze_text():
    """Analyze text input for toxicity"""
    try:
        data = request.json
        text = data.get('text', '')
        
        if not text:
            return jsonify({'error': 'No text provided'}), 400
        
        result = analyze_toxicity(text)
        return jsonify(result)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/analyze-file', methods=['POST'])
def analyze_file():
    """Analyze uploaded file for toxicity"""
    try:
        if 'file' not in request.files:
            return jsonify({'error': 'No file provided'}), 400
        
        file = request.files['file']
        
        if file.filename == '':
            return jsonify({'error': 'No file selected'}), 400
        
        if not allowed_file(file.filename):
            return jsonify({'error': 'Invalid file type. Allowed: txt, doc, docx'}), 400
        
        # Save file
        filename = secure_filename(file.filename)
        file_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(file_path)
        
        # Extract text
        text = extract_text_from_file(file_path, filename)
        
        # Clean up
        os.remove(file_path)
        
        if not text:
            return jsonify({'error': 'Could not extract text from file'}), 400
        
        # Analyze
        result = analyze_toxicity(text)
        result['filename'] = filename
        result['text_preview'] = text[:500] + ('...' if len(text) > 500 else '')
        
        return jsonify(result)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

def generate_safe_version(text):
    """Generate a safe, non-toxic version of the text using Gemini API"""
    if not gemini_model:
        return None, "Gemini API not configured. Please set GEMINI_API_KEY environment variable."
    
    try:
        prompt = f"""You are a content moderator. Rewrite the following text to remove all toxic, offensive, or inappropriate content while preserving the original meaning and intent as much as possible. Make it safe, respectful, and appropriate for all audiences.

Original text:
{text}

Please provide only the rewritten safe version without any explanations or additional text."""

        response = gemini_model.generate_content(prompt)
        safe_text = response.text.strip()
        return safe_text, None
    
    except Exception as e:
        return None, f"Error generating safe version: {str(e)}"

@app.route('/api/generate-safe', methods=['POST'])
def generate_safe():
    """Generate a safe version of toxic text using Gemini API"""
    try:
        data = request.json
        text = data.get('text', '')
        
        if not text:
            return jsonify({'error': 'No text provided'}), 400
        
        if not gemini_model:
            return jsonify({
                'error': 'Gemini API not configured. Please set GEMINI_API_KEY environment variable.'
            }), 503
        
        safe_text, error = generate_safe_version(text)
        
        if error:
            return jsonify({'error': error}), 500
        
        return jsonify({
            'original_text': text,
            'safe_text': safe_text,
            'success': True
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy', 
        'model': 'unitary/toxic-bert',
        'gemini_available': gemini_model is not None
    })

if __name__ == '__main__':
    print("Starting Flask server...")
    app.run(debug=True, host='0.0.0.0', port=5006)
