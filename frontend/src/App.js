import React, { useState } from 'react';
import axios from 'axios';
import { Upload, FileText, AlertCircle, Sparkles, CheckCircle2, XCircle } from 'lucide-react';
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Textarea } from './components/ui/textarea';
import { Badge } from './components/ui/badge';

function App() {
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const [safeText, setSafeText] = useState(null);
  const [generatingSafe, setGeneratingSafe] = useState(false);

  const handleTextChange = (e) => {
    setText(e.target.value);
    setError('');
    setSafeText(null);
  };

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      const fileExtension = selectedFile.name.split('.').pop().toLowerCase();
      if (['txt', 'doc', 'docx'].includes(fileExtension)) {
        setFile(selectedFile);
        setError('');
      } else {
        setError('Please select a .txt, .doc, or .docx file');
        setFile(null);
      }
    }
  };

  const analyzeText = async () => {
    if (!text.trim()) {
      setError('Please enter some text to analyze');
      return;
    }

    setLoading(true);
    setError('');
    setResults(null);
    setSafeText(null);

    try {
      const response = await axios.post('http://localhost:5006/api/analyze', {
        text: text
      });
      setResults(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to analyze text');
    } finally {
      setLoading(false);
    }
  };

  const analyzeFile = async () => {
    if (!file) {
      setError('Please select a file to analyze');
      return;
    }

    setLoading(true);
    setError('');
    setResults(null);
    setSafeText(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axios.post('http://localhost:5006/api/analyze-file', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      setResults(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to analyze file');
    } finally {
      setLoading(false);
    }
  };

  const generateSafeVersion = async () => {
    if (!results) return;

    setGeneratingSafe(true);
    setError('');

    try {
      const response = await axios.post('http://localhost:5006/api/generate-safe', {
        text: text || results.text_preview
      });
      setSafeText(response.data.safe_text);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to generate safe version');
    } finally {
      setGeneratingSafe(false);
    }
  };

  const clearAll = () => {
    setText('');
    setFile(null);
    setResults(null);
    setError('');
    setSafeText(null);
  };

  return (
    <div className="min-h-screen p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-3 py-12">
          <h1 className="text-5xl md:text-6xl font-bold tracking-tight">
            Sentiment Analysis
          </h1>
          <p className="text-muted-foreground text-lg">
            Detect toxic content in text using AI-powered analysis
          </p>
        </div>

        {/* Main Content */}
        <Card>
          <CardHeader>
            <CardTitle>Analyze Your Content</CardTitle>
            <CardDescription>
              Choose to input text directly or upload a document file
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <Tabs defaultValue="text" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="text">
                  <FileText className="w-4 h-4 mr-2" />
                  Text Input
                </TabsTrigger>
                <TabsTrigger value="file">
                  <Upload className="w-4 h-4 mr-2" />
                  File Upload
                </TabsTrigger>
              </TabsList>

              <TabsContent value="text" className="space-y-4 mt-6">
                <Textarea
                  placeholder="Enter text to analyze for toxic content..."
                  value={text}
                  onChange={handleTextChange}
                  rows={8}
                />
                <div className="flex gap-3">
                  <Button
                    onClick={analyzeText}
                    disabled={loading}
                    className="flex-1"
                  >
                    {loading ? 'Analyzing...' : 'Analyze Text'}
                  </Button>
                  <Button
                    onClick={clearAll}
                    disabled={loading}
                    variant="outline"
                  >
                    Clear
                  </Button>
                </div>
              </TabsContent>

              <TabsContent value="file" className="space-y-4 mt-6">
                <div className="flex items-center justify-center w-full">
                  <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer hover:bg-accent transition-colors">
                    <div className="flex flex-col items-center justify-center pt-5 pb-6">
                      <Upload className="w-8 h-8 mb-3 text-muted-foreground" />
                      <p className="mb-2 text-sm">
                        {file ? (
                          <span className="font-semibold">{file.name}</span>
                        ) : (
                          <>
                            <span className="font-semibold">Click to upload</span> or drag and drop
                          </>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">TXT, DOC, or DOCX files</p>
                    </div>
                    <input
                      type="file"
                      className="hidden"
                      accept=".txt,.doc,.docx"
                      onChange={handleFileChange}
                    />
                  </label>
                </div>
                <div className="flex gap-3">
                  <Button
                    onClick={analyzeFile}
                    disabled={loading}
                    className="flex-1"
                  >
                    {loading ? 'Analyzing...' : 'Analyze File'}
                  </Button>
                  <Button
                    onClick={clearAll}
                    disabled={loading}
                    variant="outline"
                  >
                    Clear
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Error Message */}
        {error && (
          <Card className="border-destructive/50 bg-destructive/10">
            <CardContent className="flex items-center gap-3 pt-6">
              <AlertCircle className="w-5 h-5 text-destructive" />
              <p className="text-destructive">{error}</p>
            </CardContent>
          </Card>
        )}                {/* Results */}
        {results && (
          <div className="space-y-6">
            {/* Overall Status */}
            <Card>
              <CardHeader>
                <CardTitle className="text-center">Overall Analysis</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-center">
                <div className="flex items-center justify-center">
                  {results.overall_toxic ? (
                    <Badge variant="destructive" className="text-base px-4 py-2">
                      <XCircle className="w-4 h-4 mr-2" />
                      Toxic Content Detected
                    </Badge>
                  ) : (
                    <Badge className="text-base px-4 py-2 bg-green-500/10 text-green-500 border-green-500/20">
                      <CheckCircle2 className="w-4 h-4 mr-2" />
                      Content Appears Safe
                    </Badge>
                  )}
                </div>

                {results.filename && (
                  <p className="text-muted-foreground text-sm">File: {results.filename}</p>
                )}

                {results.total_sentences && (
                  <p className="text-sm">
                    {results.toxic_sentence_count} toxic sentences out of {results.total_sentences} total
                  </p>
                )}

                {results.overall_toxic && (
                  <Button
                    onClick={generateSafeVersion}
                    disabled={generatingSafe}
                    variant="outline"
                    className="mt-4"
                  >
                    <Sparkles className="w-4 h-4 mr-2" />
                    {generatingSafe ? 'Generating...' : 'Generate Safe Version'}
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Safe Version */}
            {safeText && (
              <Card className="border-green-500/20">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5" />
                    AI-Generated Safe Version
                  </CardTitle>
                  <CardDescription>
                    Non-toxic version generated by Gemini AI
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="p-4 rounded-md bg-muted/50">
                    <p className="leading-relaxed whitespace-pre-wrap">{safeText}</p>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Toxic Sentences */}
            {results.toxic_sentences && results.toxic_sentences.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>
                    Toxic Sentences ({results.toxic_sentences.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {results.toxic_sentences.map((item, index) => (
                    <div
                      key={index}
                      className="p-4 rounded-lg border bg-muted/30 hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-start gap-3">
                        <Badge variant="secondary" className="shrink-0">
                          {index + 1}
                        </Badge>
                        <p className="flex-1 leading-relaxed text-sm">{item.text}</p>
                        <Badge variant="destructive" className="whitespace-nowrap">
                          {(item.score * 100).toFixed(1)}%
                        </Badge>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Toxic Words */}
            {results.toxic_words && results.toxic_words.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>
                    Toxic Words ({results.toxic_words.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {results.toxic_words.map((item, index) => (
                      <div key={index} className="flex items-center gap-2 px-3 py-2 rounded-md bg-muted/50 border">
                        <Badge variant="secondary">
                          {item.word}
                        </Badge>
                        <span className="text-muted-foreground text-xs">
                          {item.count}×
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Detailed Classification */}
            {results.analysis && (
              <Card>
                <CardHeader>
                  <CardTitle>
                    Detailed Classification
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {results.analysis.map((item, index) => (
                    <div key={index} className="space-y-2">
                      <div className="flex justify-between items-center text-sm">
                        <span className="font-medium capitalize">{item.label}</span>
                        <span className="text-muted-foreground">{(item.score * 100).toFixed(1)}%</span>
                      </div>
                      <div className="h-2 bg-secondary rounded-full overflow-hidden">
                        <div
                          className="h-full bg-foreground rounded-full transition-all duration-500"
                          style={{ width: `${item.score * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Text Preview */}
            {results.text_preview && (
              <Card>
                <CardHeader>
                  <CardTitle>
                    Text Preview
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="p-4 rounded-md bg-muted/30 max-h-80 overflow-y-auto">
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{results.text_preview}</p>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
