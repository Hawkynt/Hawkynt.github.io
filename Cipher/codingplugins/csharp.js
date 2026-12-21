/**
 * C# Language Plugin for Multi-Language Code Generation
 * Generates C# code from JavaScript AST using AST Pipeline
 *
 * Follows the LanguagePlugin specification exactly
 *
 * Uses AST pipeline exclusively: JS AST -> C# AST -> C# Emitter
 */

// Import the framework (Node.js environment)
(function() {
  // Use local variables to avoid global conflicts
  let LanguagePlugin, LanguagePlugins;
  let CSharpAST, CSharpEmitter, CSharpTransformer;
  let SharedTypeAwareParser = null;

if (typeof require !== 'undefined') {
  // Node.js environment
  const framework = require('./LanguagePlugin.js');
  LanguagePlugin = framework.LanguagePlugin;
  LanguagePlugins = framework.LanguagePlugins;

  // Load AST pipeline components (required)
  try {
    CSharpAST = require('./CSharpAST.js');
    const emitterModule = require('./CSharpEmitter.js');
    CSharpEmitter = emitterModule.CSharpEmitter;
    const transformerModule = require('./CSharpTransformer.js');
    CSharpTransformer = transformerModule.CSharpTransformer;
  } catch (e) {
    console.error('Failed to load C# AST pipeline components:', e.message);
    throw new Error('C# plugin requires CSharpAST, CSharpEmitter, and CSharpTransformer');
  }

  // Best-effort: pick up the shared OpCodes/framework JSDoc type knowledge that
  // TypeAwareJSASTParser builds once per process (TypeAwareJSASTParser.sharedTypeKnowledge)
  // as a fallback for callers that transpile straight from an already-parsed IL AST
  // without also threading the parser/typeKnowledge option through GenerateFromAST() -
  // without it, CSharpTransformer.getOpCodesReturnType() has nothing to consult and every
  // OpCodes.* helper (GF256Mul, GetByte, PopCountFast, ...) silently returns Object(),
  // which then skips numeric narrowing-cast insertion on assignment (CS0266/CS0029).
  try {
    SharedTypeAwareParser = require('../type-aware-transpiler.js').TypeAwareJSASTParser;
  } catch (e) {
    // Non-fatal - typeKnowledge fallback simply won't be available.
  }
} else {
  // Browser environment - use globals
  LanguagePlugin = window.LanguagePlugin;
  LanguagePlugins = window.LanguagePlugins;
  CSharpAST = window.CSharpAST;
  CSharpEmitter = window.CSharpEmitter;
  CSharpTransformer = window.CSharpTransformer;
  SharedTypeAwareParser = window.TypeAwareJSASTParser || null;
}

/**
 * C# Code Generator Plugin
 * Extends LanguagePlugin base class
 */
class CSharpPlugin extends LanguagePlugin {
  constructor() {
    super();

    // Required plugin metadata
    this.name = 'C#';
    this.extension = 'cs';
    this.icon = '🔷';
    this.description = 'C# language code generator';
    this.mimeType = 'text/x-csharp';
    this.version = '.NET 8.0+';

    // C#-specific options
    this.options = {
      indent: '    ', // 4 spaces (C# convention)
      lineEnding: '\n',
      addComments: true,
      useStrictTypes: true,
      namespace: 'CipherValidation',  // Must match framework stubs namespace
      className: 'GeneratedClass',
      useNullableTypes: true
    };
  }

  /**
   * Generate C# code from Abstract Syntax Tree using AST Pipeline
   * Pipeline: JS AST -> C# AST (via CSharpTransformer) -> C# Source (via CSharpEmitter)
   * @param {Object} ast - Parsed/Modified AST representation
   * @param {Object} options - Generation options
   * @returns {CodeGenerationResult}
   */
  GenerateFromAST(ast, options = {}) {
    // Save original options
    const originalOptions = this.options;

    try {
      // Merge options with defaults
      const mergedOptions = { ...this.options, ...options };
      this.options = mergedOptions;

      // Validate AST
      if (!ast || typeof ast !== 'object') {
        return this.CreateErrorResult('Invalid AST: must be an object');
      }

      // Verify pipeline components are available
      if (!CSharpTransformer || !CSharpEmitter) {
        return this.CreateErrorResult('C# AST pipeline components not available');
      }

      // Create transformer with options
      const transformer = new CSharpTransformer({
        namespace: mergedOptions.namespace || 'CipherValidation',
        className: mergedOptions.className || 'GeneratedClass',
        typeKnowledge: this._stubCompatibleKnowledge(mergedOptions.parser?.typeKnowledge || mergedOptions.typeKnowledge ||
          SharedTypeAwareParser?.sharedTypeKnowledge || null),
        stubMembers: this._getStubMembers()
      });

      // Transform JS AST to C# AST
      const csAst = transformer.transform(ast);

      // Create emitter with formatting options
      const emitter = new CSharpEmitter({
        indent: mergedOptions.indent || '    ',
        lineEnding: mergedOptions.lineEnding || '\n'
      });

      // Emit C# source code
      let code = emitter.emit(csAst);

      // A dependency bundled ahead of another algorithm's code (asDependency): no
      // stubs, no using directives and no Main - the main code brings those once.
      if (mergedOptions.asDependency) {
        code = code.replace(/^using\s+[^;]+;\s*$/gm, '')
          .replace(/(\s*\/\/\/[^\n]*\n)*\s*public\s+static\s+void\s+Main\s*\([^)]*\)\s*\{[^}]*\}/, '')
          .replace(/^\s*\n/, '');
      } else if (mergedOptions.generateFrameworkStubs !== false) {
        code = this._addFrameworkStubs(code, mergedOptions.namespace || 'CipherValidation');
      }

      // Collect any warnings from transformation
      const warnings = transformer.warnings || [];

      return this.CreateSuccessResult(code, [], warnings);

    } catch (error) {
      return this.CreateErrorResult('C# code generation failed: ' + error.message);
    } finally {
      // Restore original options
      this.options = originalOptions;
    }
  }

  /**
   * Validate C# code syntax using .NET compiler or basic validation
   * @param {string} code - C# source code to validate
   * @returns {Object} Validation result with success, method, and error
   */
  ValidateCodeSyntax(code) {
    // Check if .NET compiler is available first
    const dotnetAvailable = this._isDotnetAvailable();
    if (!dotnetAvailable) {
      const isBasicSuccess = this._checkBalancedSyntax(code);
      return {
        success: isBasicSuccess,
        method: 'basic',
        error: isBasicSuccess ? null : '.NET compiler not available - using basic validation'
      };
    }

    try {
      const fs = require('fs');
      const path = require('path');
      const { execSync } = require('child_process');

      // Create temporary file
      const tempFile = path.join(__dirname, '..', '.agent.tmp', `TempCSharpClass_${Date.now()}.cs`);

      // Ensure .agent.tmp directory exists
      const tempDir = path.dirname(tempFile);
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      // Wrap code in a basic class structure if needed
      let csharpCode = code;
      if (!code.includes('class ') && !code.includes('interface ') && !code.includes('struct ') && !code.includes('namespace ')) {
        const className = path.basename(tempFile, '.cs');
        csharpCode = `using System;\n\npublic class ${className} {\n${code}\n}`;
      }

      // Write code to temp file
      fs.writeFileSync(tempFile, csharpCode);

      try {
        let compileCommand;
        if (dotnetAvailable === 'csc') {
          // Use Framework compiler
          compileCommand = `csc /t:library /nologo "${tempFile}"`;
        } else {
          // Use .NET Core/5+ compiler via dotnet build
          // Create a minimal project file
          const projectFile = path.join(path.dirname(tempFile), `${path.basename(tempFile, '.cs')}.csproj`);
          const projectContent = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Library</OutputType>
    <TargetFramework>net6.0</TargetFramework>
  </PropertyGroup>
</Project>`;
          fs.writeFileSync(projectFile, projectContent);
          compileCommand = `dotnet build "${projectFile}" --verbosity quiet`;
        }

        // Try to compile the C# code
        execSync(compileCommand, {
          stdio: 'pipe',
          timeout: 3000,
          cwd: path.dirname(tempFile),
          windowsHide: true  // Prevent Windows error dialogs
        });

        // Clean up files
        fs.unlinkSync(tempFile);

        // Clean up additional files created by dotnet build
        const baseFileName = path.basename(tempFile, '.cs');
        const tempDir = path.dirname(tempFile);
        [
          path.join(tempDir, `${baseFileName}.csproj`),
          path.join(tempDir, `${baseFileName}.dll`),
          path.join(tempDir, `${baseFileName}.exe`),
          path.join(tempDir, `${baseFileName}.pdb`)
        ].forEach(file => {
          if (fs.existsSync(file)) {
            try { fs.unlinkSync(file); } catch (e) { /* ignore */ }
          }
        });

        // Clean up bin/obj folders if they exist
        ['bin', 'obj'].forEach(dir => {
          const dirPath = path.join(tempDir, dir);
          if (fs.existsSync(dirPath)) {
            try { fs.rmSync(dirPath, { recursive: true }); } catch (e) { /* ignore */ }
          }
        });

        return {
          success: true,
          method: dotnetAvailable === 'csc' ? 'csc' : 'dotnet',
          error: null
        };

      } catch (error) {
        // Clean up on error
        const baseFileName = path.basename(tempFile, '.cs');
        const tempDir = path.dirname(tempFile);

        [
          tempFile,
          path.join(tempDir, `${baseFileName}.csproj`),
          path.join(tempDir, `${baseFileName}.dll`),
          path.join(tempDir, `${baseFileName}.exe`),
          path.join(tempDir, `${baseFileName}.pdb`)
        ].forEach(file => {
          if (fs.existsSync(file)) {
            try { fs.unlinkSync(file); } catch (e) { /* ignore */ }
          }
        });

        return {
          success: false,
          method: dotnetAvailable === 'csc' ? 'csc' : 'dotnet',
          error: error.stderr?.toString() || error.message
        };
      }

    } catch (error) {
      // If .NET compiler is not available or other error, fall back to basic validation
      const isBasicSuccess = this._checkBalancedSyntax(code);
      return {
        success: isBasicSuccess,
        method: 'basic',
        error: isBasicSuccess ? null : '.NET compiler not available - using basic validation'
      };
    }
  }

  /**
   * Get .NET compiler download information
   * @returns {Object} Compiler information including name, download URL, and instructions
   */
  GetCompilerInfo() {
    return {
      name: this.name,
      compilerName: '.NET SDK',
      downloadUrl: 'https://dotnet.microsoft.com/download',
      installInstructions: [
        'Download .NET SDK from https://dotnet.microsoft.com/download',
        'Install the SDK package for your operating system',
        'Verify installation with: dotnet --version',
        'Alternative: Use Visual Studio with C# support',
        'Legacy: .NET Framework with csc.exe compiler'
      ].join('\n'),
      verifyCommand: 'dotnet --version',
      alternativeValidation: 'Basic syntax checking (balanced brackets/parentheses with C# generics)',
      packageManager: 'NuGet',
      documentation: 'https://docs.microsoft.com/en-us/dotnet/csharp/'
    };
  }

  /**
   * Check if .NET compiler is available
   * @private
   * @returns {string|boolean} 'dotnet', 'csc', or false if not available
   */
  _isDotnetAvailable() {
    try {
      const { execSync } = require('child_process');

      // Try dotnet first (cross-platform)
      try {
        execSync('dotnet --version', { stdio: 'pipe', timeout: 2000, windowsHide: true });
        return 'dotnet';
      } catch (e) {
        // Try csc (Framework compiler on Windows)
        try {
          execSync('csc /help', { stdio: 'pipe', timeout: 2000, windowsHide: true });
          return 'csc';
        } catch (e2) {
          return false;
        }
      }
    } catch (error) {
      return false;
    }
  }

  /**
   * Basic syntax validation by checking balanced delimiters
   * Handles C# generics (e.g., List<int>, Dictionary<string, object>)
   * @private
   * @param {string} code - C# source code
   * @returns {boolean} True if basic syntax checks pass
   */
  _checkBalancedSyntax(code) {
    const stack = [];
    const pairs = { '{': '}', '[': ']', '(': ')' };
    const closers = new Set(['}', ']', ')']);

    // Remove strings and comments to avoid false positives
    let cleanedCode = code
      .replace(/"(?:[^"\\]|\\.)*"/g, '""')  // Remove string contents
      .replace(/'(?:[^'\\]|\\.)*'/g, "''")  // Remove char contents
      .replace(/\/\/.*$/gm, '')              // Remove single-line comments
      .replace(/\/\*[\s\S]*?\*\//g, '');    // Remove multi-line comments

    // Handle C# generics - temporarily replace angle brackets in generic declarations
    // Pattern: Type<...> where Type starts with uppercase or is a known generic type
    cleanedCode = cleanedCode.replace(/\b[A-Z]\w*<[^>]+>/g, (match) => {
      // Count nested generics properly
      let depth = 0;
      let result = match[0];
      for (let i = 1; i < match.length; i++) {
        if (match[i] === '<') depth++;
        else if (match[i] === '>') {
          depth--;
          if (depth === 0) {
            // This is the matching closing bracket for the generic
            result += match.substring(1, i);
            break;
          }
        }
      }
      return result.replace(/[<>]/g, '');  // Remove angle brackets from generics
    });

    for (let i = 0; i < cleanedCode.length; i++) {
      const char = cleanedCode[i];

      if (char in pairs) {
        stack.push(pairs[char]);
      } else if (closers.has(char)) {
        if (stack.length === 0 || stack.pop() !== char) {
          return false;  // Unbalanced or mismatched
        }
      }
    }

    return stack.length === 0;  // All delimiters should be matched
  }

  /**
   * The members each framework stub class declares, parsed from the stub source
   * (see _addFrameworkStubs).
   * @private
   * @returns {Map<string, {base: string|null, members: Set<string>, methods: Set<string>, virtuals: Set<string>}>}
   *   class name -> base class, member names, which of them are methods and which virtual
   */
  _getStubMembers() {
    if (this._stubMembers) return this._stubMembers;
    this._stubMembers = new Map();
    const stubs = this._addFrameworkStubs('', 'Stub');
    const classPattern = /class\s+(\w+)(?:\s*:\s*(\w+))?\s*\{/g;
    let match;
    while ((match = classPattern.exec(stubs)) !== null) {
      let depth = 1, pos = match.index + match[0].length;
      while (pos < stubs.length && depth > 0) {
        if (stubs[pos] === '{') ++depth;
        else if (stubs[pos] === '}') --depth;
        ++pos;
      }
      const body = stubs.slice(match.index + match[0].length, pos - 1);
      const members = new Set();
      const methods = new Set();
      const virtuals = new Set();
      // The return type of each method, null where overloads disagree
      const returns = new Map();
      const memberPattern = /public\s+((?:virtual\s+|override\s+|static\s+)*)([\w<>\[\],?. ]+?)\s+(\w+)\s*(\{|=>|=|;|\()/g;
      let member;
      while ((member = memberPattern.exec(body)) !== null) {
        members.add(member[3]);
        if (member[4] === '(') {
          methods.add(member[3]);
          const type = member[2].trim();
          returns.set(member[3], returns.has(member[3]) && returns.get(member[3]) !== type ? null : type);
        }
        if (/virtual|override/.test(member[1])) virtuals.add(member[3]);
      }
      this._stubMembers.set(match[1], { base: match[2] || null, members, methods, virtuals, returns });
    }
    // Enums are types too, without members to inherit
    for (const enumMatch of stubs.matchAll(/public\s+enum\s+(\w+)/g))
      this._stubMembers.set(enumMatch[1], { base: null, members: new Set(), methods: new Set(), virtuals: new Set() });
    return this._stubMembers;
  }

  /**
   * The framework type knowledge as the C# stubs can honour it. The transformer
   * treats a framework-declared property as inherited and declares no field for
   * it, which is only right when the C# base-class stub (see _addFrameworkStubs)
   * actually has that member - AlgorithmFramework.js declares more (BlockSize,
   * KeySize, _key on IBlockCipherInstance, ...) than the stubs model, and a
   * subclass must keep its own field for those.
   * @private
   * @param {Object} knowledge - PreciseTypeKnowledge (or null)
   * @returns {Object} knowledge with framework properties limited to stub members
   */
  _stubCompatibleKnowledge(knowledge) {
    if (!knowledge || !knowledge.frameworkTypes) return knowledge;
    const stubMembers = this._getStubMembers();
    const declares = (className, member) => {
      for (let name = className, hops = 0; name && stubMembers.has(name) && hops < 32; ++hops) {
        const info = stubMembers.get(name);
        if (info.members.has(member)) return true;
        name = info.base;
      }
      return false;
    };
    const pascal = name => name.startsWith('_') ? name : name.charAt(0).toUpperCase() + name.slice(1);
    const frameworkTypes = {};
    for (const [className, info] of Object.entries(knowledge.frameworkTypes)) {
      const properties = {};
      for (const [prop, type] of Object.entries(info.properties || {}))
        if (declares(className, pascal(prop))) properties[prop] = type;
      const methods = {};
      for (const [method, signature] of Object.entries(info.methods || {}))
        if (method === 'constructor' || declares(className, method)) methods[method] = signature;
      frameworkTypes[className] = { ...info, properties, methods };
    }
    return Object.assign(Object.create(Object.getPrototypeOf(knowledge)), knowledge, { frameworkTypes });
  }

  /**
   * Add framework type stubs to generated C# code for compilation
   * @private
   * @param {string} code - Generated C# code
   * @param {string} namespace - Target namespace
   * @returns {string} Code with framework stubs and proper using statement ordering
   */
  _addFrameworkStubs(code, namespace) {
    // Extract all using statements from the code
    const usingRegex = /^using\s+[^;]+;\s*$/gm;
    const usings = new Set();
    let match;
    while ((match = usingRegex.exec(code)) !== null) {
      usings.add(match[0].trim());
    }

    // Add required system usings
    usings.add('using System;');
    usings.add('using System.Collections.Generic;');
    usings.add('using System.Linq;');
    usings.add('using System.Numerics;');
    usings.add(`using static ${namespace}.FrameworkFunctions;`);

    // Remove using statements from the original code
    const codeWithoutUsings = code.replace(usingRegex, '').replace(/^\s*\n/gm, '');

    // Build the using statements block
    const usingBlock = Array.from(usings).sort().join('\n');

    const stubs = `// Framework Type Stubs for Compilation
// These minimal stubs allow generated code to compile standalone

namespace ${namespace}
{
    // Enums
    // Members beyond AlgorithmFramework.js's own Object.freeze({...}) definitions are
    // additional values individual algorithm .js files reference that don't actually
    // exist in the real JS enum either (harmless there - property access on a frozen
    // object just silently reads undefined). C# has no equivalent of a silently-missing
    // enum member (CS0117), so ComplexityType's extras are declared as aliases of the
    // nearest real level rather than left out, keeping metadata
    // (Complexity/Category/SecurityStatus, ...) meaningful. Algorithm files are out of
    // scope to edit this round, so the stub absorbs the mismatch instead.
    public enum CategoryType { CHECKSUM, BLOCK, STREAM, HASH, MAC, KDF, AEAD, ASYMMETRIC, COMPRESSION, ENCODING, CLASSICAL, ECC, RANDOM, MODES, MODE, CRYPTO, SPECIAL, PADDING, PQC }
    public enum SecurityStatus { SECURE, EDUCATIONAL, DEPRECATED, BROKEN, EXPERIMENTAL, OBSOLETE, INSECURE, ACTIVE }
    public enum CountryCode { US, DE, JP, FR, GB, CN, RU, BE, KR, IL, CH, AU, NL, AT, FI, SE, NO, DK, IT, ES, CA, OTHER, INTERNATIONAL, ANCIENT, AUSTRIA, BR, CR, EU, FRANCE, GR, ID, IN, INT, INTL, MULTI, NETHERLANDS, PL, PT, SG, SINGAPORE, TR, UA, UK, UNKNOWN, ZA, BG, NZ }
    public enum ComplexityType { BEGINNER, INTERMEDIATE, ADVANCED, EXPERT, RESEARCH, BASIC = BEGINNER, ELEMENTARY = BEGINNER, TRIVIAL = BEGINNER, SIMPLE = BEGINNER, LOW = BEGINNER, MEDIUM = INTERMEDIATE, HIGH = ADVANCED }

    // Base classes
    public class Algorithm
    {
        public string Name { get; set; }
        public string Description { get; set; }
        public string Inventor { get; set; }
        public int Year { get; set; }
        public CategoryType Category { get; set; }
        public string SubCategory { get; set; }
        public SecurityStatus SecurityStatus { get; set; }
        public ComplexityType Complexity { get; set; }
        public CountryCode? Country { get; set; }
        public LinkItem[] Documentation { get; set; }
        public LinkItem[] References { get; set; }
        public Vulnerability[] KnownVulnerabilities { get; set; }
        public TestCase[] Tests { get; set; }
        public dynamic Config { get; set; }
        public int ChecksumSize { get; set; }
        public string[] Notes { get; set; }
        public KeySize[] SupportedKeySizes { get; set; }
        public KeySize[] SupportedBlockSizes { get; set; }
        // Common properties that may be used by derived classes
        public int OutputSize { get; set; }
        public int BlockSize { get; set; }
        public dynamic INITIAL_HASH { get; set; }
        public virtual IAlgorithmInstance CreateInstance(bool isInverse = false) { return null; }
    }

    // Error correction algorithm base class
    public abstract class ErrorCorrectionAlgorithm : Algorithm
    {
        public int CodeLength { get; set; }
        public int MessageLength { get; set; }
        public int MinimumDistance { get; set; }
    }

    // Algorithm type base classes - hierarchy matches AlgorithmFramework.js
    public abstract class CryptoAlgorithm : Algorithm { }
    public abstract class SymmetricCipherAlgorithm : CryptoAlgorithm { }
    public abstract class AsymmetricCipherAlgorithm : CryptoAlgorithm { }
    public abstract class BlockCipherAlgorithm : SymmetricCipherAlgorithm { public override IBlockCipherInstance CreateInstance(bool isInverse = false) { return null; } }
    public abstract class StreamCipherAlgorithm : SymmetricCipherAlgorithm { }
    // Property types below marked dynamic mirror AlgorithmFramework.js fields whose
    // JS constructors initialize them to [] (JSDoc says KeySize[], but real algorithm
    // files assign wildly inconsistent shapes at the concrete-subclass level: KeySize[],
    // plain int[], object-literal arrays {minSize,maxSize,stepSize}, or null) - a fixed
    // element type here would make one shape compile and the rest CS0029/CS1503. dynamic
    // accepts any of them without a cast, matching JS's own untyped-property semantics.
    public abstract class HashFunctionAlgorithm : Algorithm { public int DigestSize { get; set; } public int OutputSize { get; set; } public int BlockSize { get; set; } public dynamic SupportedOutputSizes { get; set; } public override IHashFunctionInstance CreateInstance(bool isInverse = false) { return null; } }
    public abstract class AeadAlgorithm : CryptoAlgorithm { public dynamic SupportedTagSizes { get; set; } public bool SupportsDetached { get; set; } }
    public abstract class MacAlgorithm : Algorithm { public dynamic SupportedMacSizes { get; set; } public bool NeedsKey { get; set; } }
    public abstract class KdfAlgorithm : Algorithm { public bool SaltRequired { get; set; } public dynamic SupportedOutputSizes { get; set; } }
    public abstract class ChecksumAlgorithm : Algorithm { }
    public abstract class CompressionAlgorithm : Algorithm { }
    public abstract class RandomAlgorithm : Algorithm { }
    public abstract class RandomGenerationAlgorithm : Algorithm { public bool IsDeterministic { get; set; } public bool IsCryptographicallySecure { get; set; } public dynamic SupportedSeedSizes { get; set; } }
    public abstract class ClassicalCipherAlgorithm : Algorithm { }
    public abstract class EncodingAlgorithm : Algorithm { }
    public abstract class AsymmetricAlgorithm : Algorithm { }
    public abstract class PaddingAlgorithm : Algorithm { public bool IsLengthIncluded { get; set; } }
    public abstract class PermutationAlgorithm : Algorithm { }
    public abstract class ModeAlgorithm : Algorithm { }
    public abstract class CipherModeAlgorithm : Algorithm { public bool RequiresIV { get; set; } public dynamic SupportedIVSizes { get; set; } }
    public abstract class CryptoWrapAlgorithm : Algorithm { }
    public abstract class SpecialAlgorithm : Algorithm { }

    // Instance interfaces: the members and behaviour of AlgorithmFramework.js's
    // IAlgorithmInstance family, one for one. Every framework method is virtual
    // so a subclass method of the same name overrides it, as in JavaScript.
    public abstract class IAlgorithmInstance
    {
        public Algorithm Algorithm { get; set; }
        public bool IsInverse { get; set; }
        public byte[] InputBuffer { get; set; } = new byte[0];
        protected IAlgorithmInstance(Algorithm algorithm) { Algorithm = algorithm; }
        // A JS subclass may call super() without the algorithm and assign it itself.
        protected IAlgorithmInstance() { }
        // Accumulates: Feed(a); Feed(b) leaves what Feed(a || b) leaves.
        public virtual void Feed(byte[] data)
        {
            if (data == null || data.Length == 0) return;
            InputBuffer = InputBuffer == null ? data.ToArray() : InputBuffer.Concat(data).ToArray();
        }
        public virtual byte[] Result() { throw new Exception("Result() not implemented"); }
        public virtual void Dispose() { InputBuffer = new byte[0]; }
    }

    public abstract class IBlockCipherInstance : IAlgorithmInstance
    {
        protected IBlockCipherInstance(Algorithm algorithm) : base(algorithm) { }
        protected IBlockCipherInstance() : base() { }
        public int BlockSize { get; set; }
        public int KeySize { get; set; }
        public byte[] _key { get; set; }
        public virtual byte[] Key { get => _key; set => _key = value; }
        public virtual byte[] EncryptBlock(byte[] block) { throw new Exception("EncryptBlock() not implemented"); }
        public virtual byte[] DecryptBlock(byte[] block) { throw new Exception("DecryptBlock() not implemented"); }
        // Refuses a buffered input that is not a whole number of blocks.
        public virtual int RequireBlockMultiple(int blockSize = 0)
        {
            var size = blockSize != 0 ? blockSize : BlockSize;
            if (!(size > 0)) throw new Exception("BlockSize not set");
            var length = InputBuffer != null ? InputBuffer.Length : 0;
            if (length % size != 0) throw new Exception("Input length must be multiple of " + size + " bytes");
            return length / size;
        }
        // Encrypts or decrypts every buffered block.
        public override byte[] Result()
        {
            if (Key == null) throw new Exception("Key not set");
            if (InputBuffer == null || InputBuffer.Length == 0) throw new Exception("No data fed");
            var blockSize = BlockSize;
            RequireBlockMultiple(blockSize);
            var output = new List<byte>();
            for (var offset = 0; offset < InputBuffer.Length; offset += blockSize)
            {
                var block = InputBuffer.Skip(offset).Take(blockSize).ToArray();
                output.AddRange(IsInverse ? DecryptBlock(block) : EncryptBlock(block));
            }
            InputBuffer = new byte[0];
            return output.ToArray();
        }
    }

    public abstract class IHashFunctionInstance : IAlgorithmInstance
    {
        protected IHashFunctionInstance(Algorithm algorithm) : base(algorithm) { }
        protected IHashFunctionInstance() : base() { }
        public int OutputSize { get; set; }
    }

    public abstract class IMacInstance : IAlgorithmInstance
    {
        protected IMacInstance(Algorithm algorithm) : base(algorithm) { }
        protected IMacInstance() : base() { }
        public virtual byte[] ComputeMac(byte[] data) { throw new Exception("ComputeMac() not implemented"); }
    }

    public abstract class IKdfInstance : IAlgorithmInstance
    {
        protected IKdfInstance(Algorithm algorithm) : base(algorithm) { }
        protected IKdfInstance() : base() { }
        public int OutputSize { get; set; }
        public int Iterations { get; set; }
    }

    public abstract class IAeadInstance : IAlgorithmInstance
    {
        protected IAeadInstance(Algorithm algorithm) : base(algorithm) { }
        protected IAeadInstance() : base() { }
        public byte[] Aad { get; set; } = new byte[0];
        public int TagSize { get; set; }
    }

    public abstract class IErrorCorrectionInstance : IAlgorithmInstance
    {
        protected IErrorCorrectionInstance(Algorithm algorithm) : base(algorithm) { }
        protected IErrorCorrectionInstance() : base() { }
        public virtual bool DetectError(byte[] data) { throw new Exception("DetectError() not implemented"); }
    }

    public abstract class IRandomGeneratorInstance : IAlgorithmInstance
    {
        protected IRandomGeneratorInstance(Algorithm algorithm) : base(algorithm) { }
        protected IRandomGeneratorInstance() : base() { }
        public virtual byte[] NextBytes(int count) { throw new Exception("NextBytes() not implemented"); }
    }

    // Support types
    public class LinkItem
    {
        public string Title { get; }
        public string Url { get; }
        public LinkItem(string title, string url) { Title = title; Url = url; }
    }

    public class Vulnerability
    {
        public string Name { get; }
        public string Uri { get; }
        public string Description { get; }
        public string Mitigation { get; }
        public Vulnerability(string name, string description) : this(name, null, description, null) { }
        public Vulnerability(string name, string description, string mitigation) : this(name, null, description, mitigation) { }
        public Vulnerability(string name, string uri, string description, string mitigation) { Name = name; Uri = uri; Description = description; Mitigation = mitigation; }
    }

    public class TestCase
    {
        public byte[] Input { get; set; }
        public byte[] Expected { get; set; }
        public string Description { get; set; }
        public string Source { get; set; }
        // Duck-typed aliases used by object-literal style test vectors: { text, uri, input, ... }
        public string Text { get => Description; set => Description = value; }
        public string Uri { get => Source; set => Source = value; }

        // Algorithm-specific test parameters. These are typed as object because the same
        // duck-typed JS field name (e.g. "seed" or "salt") is assigned byte[] in some
        // algorithms and a plain number in others - object accepts either without a cast.
        public object Key { get; set; }
        public object Iv { get; set; }
        public object Nonce { get; set; }
        public object Aad { get; set; }
        public object AssociatedData { get; set; }
        public object Tag { get; set; }
        public object TagSize { get; set; }
        public object Seed { get; set; }
        public object Salt { get; set; }
        public object SaltKey { get; set; }
        public object SaltLength { get; set; }
        public object OutputSize { get; set; }
        public object OutputLength { get; set; }
        public object KeySize { get; set; }
        public object BlockSize { get; set; }
        public object Tweak { get; set; }
        public object Iterations { get; set; }
        public object PrivateKey { get; set; }
        public object PublicKey { get; set; }
        public object OtherPublicKey { get; set; }
        public object Rounds { get; set; }
        public object Cost { get; set; }
        public object HashFunction { get; set; }
        public object HashAlgorithm { get; set; }
        public object Cipher { get; set; }
        public object Label { get; set; }
        public object Info { get; set; }
        public object SharedInfo { get; set; }
        public object Otherinfo { get; set; }
        public object TestMode { get; set; }
        public object MgfFunction { get; set; }
        public object PaddingType { get; set; }
        public object OriginalLength { get; set; }
        public object SecurityLevel { get; set; }
        public object IsKEM { get; set; }
        public object K { get; set; }
        public object T { get; set; }
        public object Al { get; set; }
        public object WS { get; set; }
        public object Overhead { get; set; }
        public object Epsilon { get; set; }
        public object Q { get; set; }
        public object PreCodeRate { get; set; }
        public object TargetOverhead { get; set; }
        public object RepetitionCount { get; set; }
        public object Stages { get; set; }
        public object C { get; set; }
        public object Delta { get; set; }
        public object Systematic { get; set; }

        // Catch-all bag for any other algorithm-specific duck-typed test parameter not
        // declared above, so the transpiler can always emit a compiling object initializer
        // / member assignment regardless of which fields a particular JS algorithm attaches
        // to its test vectors.
        private readonly Dictionary<string, object> extra = new Dictionary<string, object>();
        public object this[string key]
        {
            get => extra.TryGetValue(key, out var v) ? v : null;
            set => extra[key] = value;
        }

        public TestCase() { }
        public TestCase(byte[] input, byte[] expected, string desc, string source)
        { Input = input; Expected = expected; Description = desc; Source = source; }
        public TestCase(byte[] input, int[] expected, string desc, string source)
        { Input = input; Expected = System.Array.ConvertAll(expected, b => (byte)b); Description = desc; Source = source; }
    }

    public class KeySize
    {
        public int MinSize { get; }
        public int MaxSize { get; }
        public int Step { get; }
        public int StepSize => Step; // Alias for compatibility
        public KeySize(int min, int max, int step) { MinSize = min; MaxSize = max; Step = step; }
    }

    // Mirrors AlgorithmFramework.js's BlockAbsorber: buffers input and hands every
    // complete block but the last to processBlock; Finish passes the held tail to a
    // finalizer. The finalizer overloads cover the JS call shapes (held, pending)
    // and (held, pending, totalLength), returning a value or not.
    public class BlockAbsorber
    {
        private readonly int _blockSize;
        private readonly Action<byte[]> _processBlock;
        private readonly byte[] _held;
        private int _pending;
        private long _length;

        public BlockAbsorber(long blockSize, Action<byte[]> processBlock)
        {
            if (blockSize <= 0) throw new ArgumentException("BlockAbsorber: blockSize must be positive");
            _blockSize = (int)blockSize;
            _processBlock = processBlock ?? throw new ArgumentNullException(nameof(processBlock));
            _held = new byte[_blockSize];
        }

        public int BlockSize => _blockSize;
        public int Pending => _pending;
        // uint64, as AlgorithmFramework.js documents it
        public ulong Length => (ulong)_length;

        public void Absorb(byte[] data)
        {
            if (data == null || data.Length == 0) return;
            var offset = 0;
            while (offset < data.Length)
            {
                if (_pending == _blockSize)
                {
                    _processBlock(_held);
                    _pending = 0;
                }
                var take = Math.Min(_blockSize - _pending, data.Length - offset);
                Array.Copy(data, offset, _held, _pending, take);
                _pending += take;
                offset += take;
                _length += take;
            }
        }

        private byte[] Tail() => _held.Take(_pending).ToArray();
        public T Finish<T>(Func<byte[], int, T> finalize) => finalize(Tail(), _pending);
        public T Finish<T>(Func<byte[], int, ulong, T> finalize) => finalize(Tail(), _pending, (ulong)_length);
        public void Finish(Action<byte[], int> finalize) => finalize(Tail(), _pending);
        public void Finish(Action<byte[], int, ulong> finalize) => finalize(Tail(), _pending, (ulong)_length);

        public void Reset()
        {
            Array.Clear(_held, 0, _held.Length);
            _pending = 0;
            _length = 0;
        }
    }

    // AlgorithmFramework.js's registry: every algorithm of every generated class in the
    // program (each lists its registrations in a static Algorithms array), so an
    // algorithm finds another bundled one by name, as AlgorithmFramework.Find does.
    public static class AlgorithmFramework
    {
        private static List<Algorithm> registry;
        private static bool scanning;

        // A registry still being initialized (its Algorithms field reads null while
        // the module registering them runs) makes a scan incomplete
        private static List<Algorithm> Scan(out bool complete)
        {
            var found = new List<Algorithm>();
            complete = true;
            foreach (var type in typeof(AlgorithmFramework).Assembly.GetTypes())
            {
                // The registry is Algorithms, or RegisteredAlgorithms where a module
                // constant of the module holds that name
                var field = type.GetField("RegisteredAlgorithms", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Static)
                    ?? type.GetField("Algorithms", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Static);
                if (field == null || field.FieldType != typeof(Algorithm[])) continue;
                try
                {
                    if (field.GetValue(null) is Algorithm[] algorithms)
                    {
                        foreach (var algorithm in algorithms) if (algorithm != null) found.Add(algorithm);
                    }
                    else complete = false;
                }
                catch (Exception) { complete = false; }
            }
            return found;
        }

        public static List<Algorithm> All()
        {
            if (registry != null) return registry;
            // A lookup while the registry is being built (a module constant looking up
            // another algorithm during its own initialization) sees what exists so far
            if (scanning) return Scan(out _);
            scanning = true;
            try
            {
                var found = Scan(out var complete);
                if (!complete) return found;
                registry = found;
            }
            finally { scanning = false; }
            return registry;
        }

        public static dynamic Find(string name) => All().LastOrDefault(a => a.Name == name);
        public static void RegisterAlgorithm(object algorithm) { }
        public static dynamic[] GetAll() => All().Cast<dynamic>().ToArray();
    }

    // Mirrors AlgorithmFramework.js's free padding functions; imported with
    // "using static" so the bare JS calls resolve unchanged.
    public static class FrameworkFunctions
    {
        public static byte[][] SpongePadBlocks(byte[] held, long pending, long rate, long separator)
        {
            if (rate <= 0) throw new ArgumentException("SpongePadBlocks: rate must be positive");
            if (pending < 0 || pending > rate) throw new ArgumentException("SpongePadBlocks: pending " + pending + " outside 0.." + rate);
            var blocks = new List<byte[]>();
            var block = new byte[rate];
            for (var i = 0; i < pending; ++i) block[i] = held[i];
            var used = pending;
            if (used == rate)
            {
                blocks.Add(block);
                block = new byte[rate];
                used = 0;
            }
            block[used] = unchecked((byte)separator);
            block[rate - 1] |= 0x80;
            blocks.Add(block);
            return blocks.ToArray();
        }

        // JavaScript truthiness for values only known at runtime (dynamic).
        public static bool IsTruthy(object value)
        {
            switch (value)
            {
                case null: return false;
                case bool b: return b;
                case string s: return s.Length != 0;
                case double d: return d != 0 && !double.IsNaN(d);
                case float f: return f != 0 && !float.IsNaN(f);
                case BigInteger big: return !big.IsZero;
                case char ch: return ch != 0;
                case IConvertible c when value.GetType().IsPrimitive: return c.ToDecimal(null) != 0;
                default: return true;
            }
        }

        // Web Crypto's crypto.getRandomValues: fills the buffer from the platform CSPRNG.
        public static T[] GetRandomValues<T>(T[] buffer) where T : struct
        {
            System.Security.Cryptography.RandomNumberGenerator.Fill(System.Runtime.InteropServices.MemoryMarshal.AsBytes(buffer.AsSpan()));
            return buffer;
        }

        // JavaScript's BigInt(text): decimal, or 0x/0o/0b prefixed, optionally signed
        public static BigInteger ParseBigInt(string text)
        {
            var s = (text ?? "").Trim();
            bool negative = s.StartsWith("-");
            if (negative || s.StartsWith("+")) s = s.Substring(1);
            int radix = 10;
            if (s.Length > 1 && s[0] == '0' && "xXoObB".IndexOf(s[1]) >= 0)
            {
                radix = char.ToLowerInvariant(s[1]) == 'x' ? 16 : char.ToLowerInvariant(s[1]) == 'o' ? 8 : 2;
                s = s.Substring(2);
            }
            if (s.Length == 0) return BigInteger.Zero;
            BigInteger value = BigInteger.Zero;
            foreach (char c in s)
            {
                int digit = c <= '9' ? c - '0' : char.ToLowerInvariant(c) - 'a' + 10;
                if (digit < 0 || digit >= radix) throw new FormatException("Cannot convert " + text + " to a BigInt");
                value = value * radix + digit;
            }
            return negative ? -value : value;
        }

        // JavaScript's string.padStart/padEnd: the pad string repeated (and cut) to the length
        public static string PadString(object value, int length, object pad, bool atStart)
        {
            string s = value?.ToString() ?? "", p = pad?.ToString() ?? " ";
            if (s.Length >= length || p.Length == 0) return s;
            var fill = new System.Text.StringBuilder();
            while (fill.Length < length - s.Length) fill.Append(p);
            var padding = fill.ToString(0, length - s.Length);
            return atStart ? padding + s : s + padding;
        }

        // JavaScript multiplies numbers as doubles: a product past 2^53 is rounded,
        // then wrapped to the C# result type as ToInt32/ToUint32 would
        public static int JsMul(int a, int b) => unchecked((int)JsProductBits((double)a * b));
        public static uint JsMul(uint a, uint b) => unchecked((uint)JsProductBits((double)a * b));
        public static long JsMul(long a, long b) => JsProductBits((double)a * b);
        // (a fraction among the factors: the double product)
        public static double JsMul(double a, double b) => a * b;
        // A double to 32 bits as JavaScript's ToUint32/ToInt32: truncated, modulo 2^32
        // (a C# cast of a double past the target's range does not wrap)
        public static uint JsToUint32(double v) => double.IsNaN(v) || double.IsInfinity(v) ? 0u : unchecked((uint)(long)(Math.Truncate(v) % 4294967296.0));
        public static int JsToInt32(double v) => unchecked((int)JsToUint32(v));
        private static long JsProductBits(double product)
        {
            const double two63 = 9223372036854775808.0, two64 = 18446744073709551616.0;
            if (product >= -two63 && product < two63) return (long)product;
            double rest = product % two64;
            if (rest >= two63) rest -= two64;
            else if (rest < -two63) rest += two64;
            return (long)rest;
        }

        // JavaScript's string.slice: a negative bound counts from the end, both clamp
        // JavaScript typeof: a 64-bit integer stands for a BigInt, the narrower ones and
        // floating point for a number, a missing value (null) for undefined
        public static string JsTypeOf(object value) => value switch
        {
            null => "undefined",
            bool => "boolean",
            string or char => "string",
            System.Numerics.BigInteger or long or ulong => "bigint",
            byte or sbyte or short or ushort or int or uint or float or double or decimal => "number",
            System.Delegate => "function",
            _ => "object"
        };
        // A converted copy of an array, converted back to the element type of the array
        // it was made from (like), as a JavaScript array holding the same numbers
        public static T[] ArrayAs<T, S>(S[] source, T[] like) => source?.Select(v => JsNumberAs<T>(v)).ToArray();
        // A dynamic value as an array of T: itself when it is one, else its elements
        // converted (a byte[] given where an int32[] is declared)
        public static T[] AsArrayOf<T>(object value) => value switch
        {
            null => null,
            T[] same => same,
            System.Collections.IEnumerable items => items.Cast<object>().Select(JsNumberAs<T>).ToArray(),
            _ => throw new System.InvalidCastException(value.GetType().Name + " is no array")
        };
        // A JavaScript number as T, keeping the low bits for a narrower unsigned T
        static T JsNumberAs<T>(object v) =>
            v is T same ? same : (T)System.Convert.ChangeType(System.Convert.ToInt64(v) & (typeof(T) == typeof(byte) ? 0xFF : typeof(T) == typeof(ushort) ? 0xFFFF : typeof(T) == typeof(uint) ? 0xFFFFFFFFL : -1L), typeof(T));
        // obj[name] on an object: its property or field of that name (as declared,
        // or PascalCased as C# declares it); undefined (null) when it has none
        public static dynamic JsMember(object obj, string name)
        {
            if (obj == null || string.IsNullOrEmpty(name)) return null;
            var type = obj.GetType();
            const System.Reflection.BindingFlags flags = System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance;
            foreach (var candidate in new[] { name, char.ToUpperInvariant(name[0]) + name.Substring(1) })
            {
                var property = type.GetProperty(candidate, flags);
                if (property != null && property.GetIndexParameters().Length == 0) return property.GetValue(obj);
                var field = type.GetField(candidate, flags);
                if (field != null) return field.GetValue(obj);
            }
            return null;
        }
        public static string JsSlice(string s, int start) => JsSlice(s, start, s.Length);
        public static string JsSlice(string s, int start, int end)
        {
            int from = start < 0 ? Math.Max(s.Length + start, 0) : Math.Min(start, s.Length);
            int to = end < 0 ? Math.Max(s.Length + end, 0) : Math.Min(end, s.Length);
            return to > from ? s.Substring(from, to - from) : "";
        }

        // JavaScript's string.substr(start, length)
        public static string JsSubstr(string s, int start, int length)
        {
            int from = start < 0 ? Math.Max(s.Length + start, 0) : Math.Min(start, s.Length);
            return s.Substring(from, Math.Max(Math.Min(length, s.Length - from), 0));
        }

        // JavaScript's string.split: an empty separator gives the characters
        public static string[] JsSplit(string s, object separator)
        {
            if (separator == null) return new[] { s };
            string text = separator.ToString();
            if (text.Length == 0) return s.Select(c => c.ToString()).ToArray();
            return s.Split(text);
        }

        // JavaScript's bigint.toString(radix): lowercase digits, leading '-' for negatives.
        public static string ToRadixString(BigInteger value, long radix)
        {
            if (radix < 2 || radix > 36) throw new ArgumentOutOfRangeException(nameof(radix));
            if (value.IsZero) return "0";
            const string digits = "0123456789abcdefghijklmnopqrstuvwxyz";
            var negative = value.Sign < 0;
            var remaining = BigInteger.Abs(value);
            var result = new System.Text.StringBuilder();
            while (!remaining.IsZero)
            {
                result.Insert(0, digits[(int)(remaining % radix)]);
                remaining /= radix;
            }
            if (negative) result.Insert(0, '-');
            return result.ToString();
        }

        private static T Option<T>(object options, string name, T fallback)
        {
            var property = options?.GetType().GetProperty(name);
            var value = property?.GetValue(options);
            return value == null ? fallback : (T)Convert.ChangeType(value, typeof(T));
        }

        // totalLength is a uint64 in AlgorithmFramework.js (BlockAbsorber.Finish hands one over)
        public static byte[][] MerkleDamgardBlocks(byte[] held, long pending, ulong totalLength, object options)
            => MerkleDamgardBlocks(held, pending, (long)Math.Min(totalLength, (ulong)long.MaxValue), options);

        public static byte[][] MerkleDamgardBlocks(byte[] held, long pending, long totalLength, object options)
        {
            var blockSize = Option(options, "BlockSize", 0);
            if (blockSize <= 0) throw new ArgumentException("MerkleDamgardBlocks: blockSize must be positive");
            if (pending < 0 || pending > blockSize) throw new ArgumentException("MerkleDamgardBlocks: pending " + pending + " outside 0.." + blockSize);
            var padByte = Option(options, "PadByte", 0x80);
            var lengthBytes = Option(options, "LengthBytes", 8);
            var littleEndian = Option(options, "LengthLittleEndian", false);
            var inBits = Option(options, "LengthInBits", true);
            if (lengthBytes < 0 || lengthBytes >= blockSize) throw new ArgumentException("MerkleDamgardBlocks: lengthBytes " + lengthBytes + " does not fit a " + blockSize + "-byte block");

            var blocks = new List<byte[]>();
            var block = new byte[blockSize];
            for (var i = 0; i < pending; ++i) block[i] = held[i];
            var used = (int)pending;
            if (used == blockSize)
            {
                blocks.Add(block);
                block = new byte[blockSize];
                used = 0;
            }
            block[used++] = unchecked((byte)padByte);
            if (used > blockSize - lengthBytes)
            {
                blocks.Add(block);
                block = new byte[blockSize];
            }
            var remaining = new BigInteger(Math.Max(0, totalLength)) * (inBits ? 8 : 1);
            for (var i = 0; i < lengthBytes; ++i)
            {
                var index = littleEndian ? i : lengthBytes - 1 - i;
                block[blockSize - lengthBytes + index] = (byte)(remaining % 256);
                remaining /= 256;
            }
            blocks.Add(block);
            return blocks.ToArray();
        }
    }

    // Mirrors OpCodes.js's own OpCodes._BitStream (constructed via
    // OpCodes.CreateBitStream(initialBytes)) - an MSB-first bit-packing writer/reader
    // used by compression algorithms (e.g. compression/golomb-bitstream.js) needing
    // precise sub-byte-granularity bit I/O. A direct, method-for-method port of the
    // real JS implementation (see OpCodes.js's own _BitStream for the source of truth).
    public class BitStream
    {
        private uint buffer = 0;
        private int bufferBits = 0;
        private readonly List<byte> byteArray = new List<byte>();
        private int readPosition = 0;
        private int totalBitsWritten = 0;

        public BitStream(byte[] initialBytes = null)
        {
            if (initialBytes != null && initialBytes.Length > 0)
            {
                byteArray.AddRange(initialBytes);
                totalBitsWritten = initialBytes.Length * 8;
            }
        }

        public void WriteBits(uint value, int numBits)
        {
            if (numBits <= 0 || numBits > 32) throw new Exception("BitStream.writeBits: numBits must be 1-32");
            uint mask = numBits == 32 ? 0xFFFFFFFFu : (1u << numBits) - 1;
            value &= mask;
            buffer = (buffer << numBits) | value;
            bufferBits += numBits;
            totalBitsWritten += numBits;
            while (bufferBits >= 8)
            {
                bufferBits -= 8;
                byteArray.Add(unchecked((byte)((buffer >> bufferBits) & 0xFF)));
                buffer = bufferBits > 0 ? (buffer & ((1u << bufferBits) - 1)) : 0;
            }
        }
        public void WriteBit(uint bit) => WriteBits(bit & 1, 1);
        public void WriteByte(uint value) => WriteBits(value & 0xFF, 8);
        public void WriteBytes(byte[] bytes) { foreach (var b in bytes) WriteByte(b); }
        public void WriteUint16BE(uint value) { WriteBits((value >> 8) & 0xFF, 8); WriteBits(value & 0xFF, 8); }
        public void WriteUint16LE(uint value) { WriteBits(value & 0xFF, 8); WriteBits((value >> 8) & 0xFF, 8); }
        public void WriteUint32BE(uint value) { WriteBits((value >> 24) & 0xFF, 8); WriteBits((value >> 16) & 0xFF, 8); WriteBits((value >> 8) & 0xFF, 8); WriteBits(value & 0xFF, 8); }
        public void WriteUint32LE(uint value) { WriteBits(value & 0xFF, 8); WriteBits((value >> 8) & 0xFF, 8); WriteBits((value >> 16) & 0xFF, 8); WriteBits((value >> 24) & 0xFF, 8); }
        public void WriteVarInt(uint value) { while (value >= 0x80) { WriteByte((value & 0x7F) | 0x80); value >>= 7; } WriteByte(value & 0x7F); }
        // A JavaScript number argument may arrive signed (an int, a dynamic int): the
        // writers take its low 32 bits, as the JavaScript ones do
        public void WriteBits(long value, int numBits) => WriteBits(unchecked((uint)value), numBits);
        public void WriteBit(long bit) => WriteBit(unchecked((uint)bit));
        public void WriteByte(long value) => WriteByte(unchecked((uint)value));
        public void WriteUint16BE(long value) => WriteUint16BE(unchecked((uint)value));
        public void WriteUint16LE(long value) => WriteUint16LE(unchecked((uint)value));
        public void WriteUint32BE(long value) => WriteUint32BE(unchecked((uint)value));
        public void WriteUint32LE(long value) => WriteUint32LE(unchecked((uint)value));
        public void WriteVarInt(long value) => WriteVarInt(unchecked((uint)value));
        public void WriteUnary(int value) { for (int i = 0; i < value; ++i) WriteBit(1); WriteBit(0); }
        public void AlignToByte() { while (bufferBits % 8 != 0) WriteBit(0); }

        public uint ReadBits(int numBits)
        {
            if (numBits <= 0 || numBits > 32) throw new Exception("BitStream.readBits: numBits must be 1-32");
            uint result = 0;
            int bitsRead = 0;
            while (bitsRead < numBits)
            {
                int byteIndex = readPosition / 8;
                int bitOffset = readPosition % 8;
                if (byteIndex >= byteArray.Count)
                {
                    if (bitsRead == 0) throw new Exception("BitStream.readBits: No more data available");
                    break;
                }
                byte currentByte = byteArray[byteIndex];
                int availableBits = 8 - bitOffset;
                int bitsToRead = Math.Min(numBits - bitsRead, availableBits);
                uint mask = (1u << bitsToRead) - 1;
                uint extractedBits = ((uint)currentByte >> (availableBits - bitsToRead)) & mask;
                result = (result << bitsToRead) | extractedBits;
                bitsRead += bitsToRead;
                readPosition += bitsToRead;
            }
            return result;
        }
        public uint ReadBit() => ReadBits(1);
        public byte ReadByte() => unchecked((byte)ReadBits(8));
        public byte[] ReadBytes(int count) { var bytes = new byte[count]; for (int i = 0; i < count; ++i) bytes[i] = ReadByte(); return bytes; }
        public uint PeekBits(int numBits) { var saved = readPosition; var result = ReadBits(numBits); readPosition = saved; return result; }
        public void SkipBits(int numBits) { readPosition += numBits; var max = byteArray.Count * 8; if (readPosition > max) readPosition = max; }
        public bool HasMoreBits() => readPosition < byteArray.Count * 8;
        public int GetRemainingBits() => Math.Max(0, byteArray.Count * 8 - readPosition);
        public void ResetReadPosition() => readPosition = 0;
        public void SeekBits(uint bitOffset) { int max = byteArray.Count * 8; int offset = unchecked((int)(bitOffset & 0x7FFFFFFF)); readPosition = offset > max ? max : (offset > 0 ? offset : 0); }
        public uint ReadVarInt()
        {
            uint result = 0; int shift = 0; byte b;
            do
            {
                if (shift >= 32) throw new Exception("BitStream.readVarInt: Integer overflow");
                b = ReadByte();
                result |= (uint)(b & 0x7F) << shift;
                shift += 7;
            } while ((b & 0x80) != 0);
            return result;
        }
        public int ReadUnary() { int count = 0; while (HasMoreBits() && ReadBit() == 1) ++count; return count; }
        public bool IsAligned() => bufferBits % 8 == 0;

        public byte[] ToArray(bool padLastByte = true)
        {
            if (bufferBits > 0 && padLastByte)
            {
                int paddingBits = 8 - bufferBits;
                buffer <<= paddingBits;
                byteArray.Add(unchecked((byte)(buffer & 0xFF)));
                buffer = 0; bufferBits = 0;
            }
            return byteArray.ToArray();
        }
        public int GetBitLength() => totalBitsWritten;
        public int GetByteLength() => byteArray.Count + bufferBits / 8 + (bufferBits % 8 > 0 ? 1 : 0);
        public void Clear() { buffer = 0; bufferBits = 0; byteArray.Clear(); readPosition = 0; totalBitsWritten = 0; }
    }

    // OpCodes helper class
    public static class OpCodes
    {
        public static byte[] AnsiToBytes(string s) => System.Text.Encoding.ASCII.GetBytes(s);
        public static byte[] AsciiToBytes(string s) => System.Text.Encoding.ASCII.GetBytes(s);
        public static byte[] Hex8ToBytes(string hex) {
            var bytes = new byte[hex.Length / 2];
            for (int i = 0; i < bytes.Length; ++i)
                bytes[i] = System.Convert.ToByte(hex.Substring(i * 2, 2), 16);
            return bytes;
        }
        public static string BytesToHex8(byte[] bytes) {
            var sb = new System.Text.StringBuilder(bytes.Length * 2);
            foreach (var b in bytes) sb.Append(b.ToString("x2"));
            return sb.ToString();
        }
        public static uint ToUint32(dynamic v) => System.Convert.ToUInt32(v);
        public static ulong ToUint64(dynamic v) => System.Convert.ToUInt64(v);
        public static int ToInt32(dynamic v) => System.Convert.ToInt32(v);
        public static uint OrN(uint a, uint b) => a | b;
        public static uint AndN(uint a, uint b) => a & b;
        public static uint XorN(uint a, uint b) => a ^ b;
        public static uint NotN(uint a) => ~a;
        public static uint Shl32(uint v, int n) => v << n;
        public static uint Shr32(uint v, int n) => v >> n;
        public static ulong Shl64(ulong v, int n) => v << n;
        public static ulong Shr64(ulong v, int n) => v >> n;
        public static uint RotL32(uint v, int n) => (v << n) | (v >> (32 - n));
        public static uint RotR32(uint v, int n) => (v >> n) | (v << (32 - n));
        public static ushort RotL16(ushort v, int n) => (ushort)((v << n) | (v >> (16 - n)));
        public static ushort RotR16(ushort v, int n) => (ushort)((v >> n) | (v << (16 - n)));
        public static byte RotL8(byte v, int n) => (byte)((v << n) | (v >> (8 - n)));
        public static byte RotR8(byte v, int n) => (byte)((v >> n) | (v << (8 - n)));
        public static ulong RotL64(ulong v, int n) => (v << n) | (v >> (64 - n));
        public static ulong RotR64(ulong v, int n) => (v >> n) | (v << (64 - n));
        // Split-word (low32, high32, positions) 64-bit rotate overloads - mirrors
        // OpCodes.js's RotL64/RotR64(low, high, positions), used by ciphers that keep
        // 64-bit words as separate 32-bit halves (e.g. Threefish) rather than a native
        // ulong. Returns a (Low, High) tuple - PascalCase to match how CSharpTransformer
        // always emits tuple member access (see createTupleType/parseObjectTypeToTuple).
        public static (uint Low, uint High) RotL64(uint low, uint high, int positions) {
            positions &= 63;
            if (positions == 0) return (low, high);
            if (positions < 32) {
                uint newHigh = (high << positions) | (low >> (32 - positions));
                uint newLow = (low << positions) | (high >> (32 - positions));
                return (newLow, newHigh);
            }
            positions -= 32;
            if (positions == 0) return (high, low);
            {
                uint newHigh = (low << positions) | (high >> (32 - positions));
                uint newLow = (high << positions) | (low >> (32 - positions));
                return (newLow, newHigh);
            }
        }
        public static (uint Low, uint High) RotR64(uint low, uint high, int positions) {
            positions &= 63;
            if (positions == 0) return (low, high);
            if (positions < 32) {
                uint newLow = (low >> positions) | (high << (32 - positions));
                uint newHigh = (high >> positions) | (low << (32 - positions));
                return (newLow, newHigh);
            }
            positions -= 32;
            if (positions == 0) return (high, low);
            {
                uint newLow = (high >> positions) | (low << (32 - positions));
                uint newHigh = (low >> positions) | (high << (32 - positions));
                return (newLow, newHigh);
            }
        }
        // Count leading zeros (CLZ) - compatible with all .NET versions
        public static int Clz32(uint v) { if (v == 0) return 32; int n = 0; if ((v & 0xFFFF0000u) == 0) { n += 16; v <<= 16; } if ((v & 0xFF000000u) == 0) { n += 8; v <<= 8; } if ((v & 0xF0000000u) == 0) { n += 4; v <<= 4; } if ((v & 0xC0000000u) == 0) { n += 2; v <<= 2; } if ((v & 0x80000000u) == 0) { ++n; } return n; }
        public static int Clz64(ulong v) { if (v == 0) return 64; return v > 0xFFFFFFFFuL ? Clz32((uint)(v >> 32)) : 32 + Clz32((uint)v); }
        public static uint BitMask(int bits) => bits >= 32 ? 0xFFFFFFFFu : (1u << bits) - 1;
        public static ulong BitMask64(int bits) => bits >= 64 ? 0xFFFFFFFFFFFFFFFFuL : (1uL << bits) - 1;
        public static byte[] Unpack16BE(ushort v) => new byte[] { (byte)(v >> 8), (byte)v };
        public static byte[] Unpack16LE(ushort v) => new byte[] { (byte)v, (byte)(v >> 8) };
        public static byte[] Unpack32BE(uint v) => new byte[] { (byte)(v >> 24), (byte)(v >> 16), (byte)(v >> 8), (byte)v };
        public static byte[] Unpack32LE(uint v) => new byte[] { (byte)v, (byte)(v >> 8), (byte)(v >> 16), (byte)(v >> 24) };
        public static byte[] Unpack64BE(ulong v) => new byte[] { (byte)(v >> 56), (byte)(v >> 48), (byte)(v >> 40), (byte)(v >> 32), (byte)(v >> 24), (byte)(v >> 16), (byte)(v >> 8), (byte)v };
        public static byte[] Unpack64LE(ulong v) => new byte[] { (byte)v, (byte)(v >> 8), (byte)(v >> 16), (byte)(v >> 24), (byte)(v >> 32), (byte)(v >> 40), (byte)(v >> 48), (byte)(v >> 56) };
        public static ushort Pack16BE(byte b0, byte b1) => (ushort)(((ushort)b0 << 8) | b1);
        public static ushort Pack16LE(byte b0, byte b1) => (ushort)(b0 | ((ushort)b1 << 8));
        public static uint Pack32BE(byte b0, byte b1, byte b2, byte b3) => ((uint)b0 << 24) | ((uint)b1 << 16) | ((uint)b2 << 8) | b3;
        public static uint Pack32LE(byte b0, byte b1, byte b2, byte b3) => b0 | ((uint)b1 << 8) | ((uint)b2 << 16) | ((uint)b3 << 24);
        public static ulong Pack64BE(byte b0, byte b1, byte b2, byte b3, byte b4, byte b5, byte b6, byte b7) =>
            ((ulong)b0 << 56) | ((ulong)b1 << 48) | ((ulong)b2 << 40) | ((ulong)b3 << 32) | ((ulong)b4 << 24) | ((ulong)b5 << 16) | ((ulong)b6 << 8) | b7;
        public static ulong Pack64LE(byte b0, byte b1, byte b2, byte b3, byte b4, byte b5, byte b6, byte b7) =>
            b0 | ((ulong)b1 << 8) | ((ulong)b2 << 16) | ((ulong)b3 << 24) | ((ulong)b4 << 32) | ((ulong)b5 << 40) | ((ulong)b6 << 48) | ((ulong)b7 << 56);
        // Overloads accepting uint for compatibility with uint[] arrays (uses low 8 bits of each value)
        public static ushort Pack16BE(uint b0, uint b1) => Pack16BE((byte)b0, (byte)b1);
        public static ushort Pack16LE(uint b0, uint b1) => Pack16LE((byte)b0, (byte)b1);
        public static uint Pack32BE(uint b0, uint b1, uint b2, uint b3) => Pack32BE((byte)b0, (byte)b1, (byte)b2, (byte)b3);
        public static uint Pack32LE(uint b0, uint b1, uint b2, uint b3) => Pack32LE((byte)b0, (byte)b1, (byte)b2, (byte)b3);
        public static ulong Pack64BE(uint b0, uint b1, uint b2, uint b3, uint b4, uint b5, uint b6, uint b7) =>
            Pack64BE((byte)b0, (byte)b1, (byte)b2, (byte)b3, (byte)b4, (byte)b5, (byte)b6, (byte)b7);
        public static ulong Pack64LE(uint b0, uint b1, uint b2, uint b3, uint b4, uint b5, uint b6, uint b7) =>
            Pack64LE((byte)b0, (byte)b1, (byte)b2, (byte)b3, (byte)b4, (byte)b5, (byte)b6, (byte)b7);
        // NOTE: Int overloads removed to avoid ambiguity with byte overloads
        // When mixing byte (from array access) and int (from literals), use explicit casts
        // e.g., Pack32LE(data[0], data[1], (byte)0, (byte)0)
        public static byte[] XorArrays(byte[] a, byte[] b) {
            var result = new byte[a.Length];
            for (int i = 0; i < a.Length; ++i) result[i] = (byte)(a[i] ^ b[i]);
            return result;
        }
        public static void ClearArray(byte[] arr) => System.Array.Clear(arr, 0, arr.Length);
        public static bool IsInteger(double v) => v == Math.Floor(v);
        // OpCodes.SecureRandomBytes(count): count bytes from the platform CSPRNG
        public static byte[] SecureRandomBytes(int count) {
            var result = new byte[count];
            System.Security.Cryptography.RandomNumberGenerator.Fill(result);
            return result;
        }
        public static byte[] ConcatArrays(byte[] a, byte[] b) {
            var result = new byte[a.Length + b.Length];
            System.Array.Copy(a, 0, result, 0, a.Length);
            System.Array.Copy(b, 0, result, a.Length, b.Length);
            return result;
        }
        // Matches OpCodes.js's REAL signature - ConcatArrays(arrays) takes a single
        // ARRAY OF ARRAYS (its own JSDoc param is uint8[][] arrays), not two flat
        // arrays (the overload above is a convenience shape for the common
        // two-array call site, not what the JS source itself calls when passed a
        // literal array of several byte[] results, e.g. a test-vector building
        // Expected via OpCodes.ConcatArrays([OpCodes.Unpack32LE(x), ...]) ).
        public static byte[] ConcatArrays(byte[][] arrays) {
            int totalLength = 0;
            for (int i = 0; i < arrays.Length; ++i) totalLength += arrays[i].Length;
            var result = new byte[totalLength];
            int offset = 0;
            for (int i = 0; i < arrays.Length; ++i) {
                System.Array.Copy(arrays[i], 0, result, offset, arrays[i].Length);
                offset += arrays[i].Length;
            }
            return result;
        }
        // Array.prototype.slice: a negative bound counts from the end, both are
        // clamped to the array, and an end before the start gives nothing.
        public static byte[] SliceArray(byte[] arr, int start, int end) => SliceArray<byte>(arr, start, end);
        // Generic fallback for non-byte element arrays (e.g. uint[] bit/word arrays -
        // common in permutation-heavy ciphers like DES). The non-generic byte[]
        // overload above is still preferred by C# overload resolution for byte[]
        // arguments, so this only ever applies where no byte[] overload matches.
        public static T[] SliceArray<T>(T[] arr, int start, int end) {
            int length = arr.Length;
            int from = start < 0 ? Math.Max(length + start, 0) : Math.Min(start, length);
            int to = end < 0 ? Math.Max(length + end, 0) : Math.Min(end, length);
            var result = new T[Math.Max(to - from, 0)];
            System.Array.Copy(arr, from, result, 0, result.Length);
            return result;
        }
        public static uint ToDWord(long v) => (uint)(v & 0xFFFFFFFF);
        public static uint ToDWord(ulong v) => (uint)(v & 0xFFFFFFFF);
        public static uint ToDWord(int v) => (uint)v;
        public static uint ToDWord(uint v) => v;
        public static uint[] Hex32ToDWords(string hex) {
            var words = new uint[hex.Length / 8];
            for (int i = 0; i < words.Length; ++i)
                words[i] = System.Convert.ToUInt32(hex.Substring(i * 8, 8), 16);
            return words;
        }
        // Constant-time comparison to prevent timing attacks
        public static bool SecureCompare(byte[] a, byte[] b) {
            if (a == null || b == null || a.Length != b.Length) return false;
            int diff = 0;
            for (int i = 0; i < a.Length; ++i) diff |= a[i] ^ b[i];
            return diff == 0;
        }
        // OpCodes.ConstantTimeCompare: the first length elements (0: the shorter
        // array's length), missing ones as 0, and the lengths must match too
        public static bool ConstantTimeCompare(byte[] a, byte[] b, int length = 0) {
            if (length == 0) length = Math.Min(a.Length, b.Length);
            int diff = 0;
            for (int i = 0; i < length; ++i) diff |= (i < a.Length ? a[i] : 0) ^ (i < b.Length ? b[i] : 0);
            diff |= a.Length ^ b.Length;
            return diff == 0;
        }
        // Fill array with value
        public static void Fill(byte[] arr, byte value) { for (int i = 0; i < arr.Length; ++i) arr[i] = value; }
        public static void Fill(uint[] arr, uint value) { for (int i = 0; i < arr.Length; ++i) arr[i] = value; }
        public static void Fill(int[] arr, int value) { for (int i = 0; i < arr.Length; ++i) arr[i] = value; }
        public static void Fill<T>(T[] arr, T value) => Array.Fill(arr, value);
        // arr.fill(value, start[, end]): JavaScript's bounds, negative ones from the end
        public static T[] FillRange<T>(T[] arr, T value, int start, int end = int.MaxValue) {
            int n = arr.Length;
            int from = start < 0 ? Math.Max(n + start, 0) : Math.Min(start, n);
            int to = end < 0 ? Math.Max(n + end, 0) : Math.Min(end, n);
            for (int i = from; i < to; ++i) arr[i] = value;
            return arr;
        }
        // JS's array.sort([compareFn]) both mutates IN PLACE and yields the SAME array
        // reference as its value - unlike System.Array.Sort, which is void and cannot be
        // used as an expression (e.g. const sorted = arr.sort(cmp)). These sort in
        // place, exactly like Array.Sort, then hand the same reference back so callers
        // can use the call as a value wherever JS could.
        public static T[] SortArray<T>(T[] arr) { System.Array.Sort(arr); return arr; }
        public static T[] SortArray<T>(T[] arr, System.Comparison<T> comparer) { System.Array.Sort(arr, comparer); return arr; }
        // Array copy operations
        public static void ArrayCopy(byte[] src, int srcOffset, byte[] dst, int dstOffset, int length) => System.Array.Copy(src, srcOffset, dst, dstOffset, length);
        public static void ArrayCopy(uint[] src, int srcOffset, uint[] dst, int dstOffset, int length) => System.Array.Copy(src, srcOffset, dst, dstOffset, length);
        // Convert between byte[] and uint[]
        public static uint[] BytesToUint32Array(byte[] bytes) {
            var result = new uint[bytes.Length / 4];
            for (int i = 0; i < result.Length; ++i)
                result[i] = Pack32LE(bytes[i * 4], bytes[i * 4 + 1], bytes[i * 4 + 2], bytes[i * 4 + 3]);
            return result;
        }
        public static byte[] Uint32ArrayToBytes(uint[] arr) {
            var result = new byte[arr.Length * 4];
            for (int i = 0; i < arr.Length; ++i) {
                var bytes = Unpack32LE(arr[i]);
                result[i * 4] = bytes[0]; result[i * 4 + 1] = bytes[1];
                result[i * 4 + 2] = bytes[2]; result[i * 4 + 3] = bytes[3];
            }
            return result;
        }
        // Galois Field multiplication (GF(2^8) with polynomial 0x11b)
        public static byte GF256Mul(byte a, byte b) {
            byte result = 0;
            while (b != 0) {
                if ((b & 1) != 0) result ^= a;
                bool highBit = (a & 0x80) != 0;
                a <<= 1;
                if (highBit) a ^= 0x1b; // AES polynomial
                b >>= 1;
            }
            return result;
        }
        public static byte GF256Mul(byte a, byte b, byte poly) {
            byte result = 0;
            while (b != 0) {
                if ((b & 1) != 0) result ^= a;
                bool highBit = (a & 0x80) != 0;
                a <<= 1;
                if (highBit) a ^= poly;
                b >>= 1;
            }
            return result;
        }
        // OpCodes.js GFMul: multiplication in GF(2^width) modulo an irreducible polynomial
        public static uint GFMul(long a, long b, long irreducible, long width) {
            long result = 0;
            long mask = (1L << (int)width) - 1;
            while (b != 0) {
                if ((b & 1) != 0) result ^= a;
                a <<= 1;
                if ((a & (1L << (int)width)) != 0) a ^= irreducible;
                a &= mask;
                b >>= 1;
            }
            return (uint)result;
        }
        // Modular operations
        public static uint ModPow(uint b, uint e, uint m) {
            if (m == 1) return 0;
            uint result = 1;
            b %= m;
            while (e > 0) {
                if ((e & 1) == 1) result = (uint)((ulong)result * b % m);
                e >>= 1;
                b = (uint)((ulong)b * b % m);
            }
            return result;
        }
        public static ulong ModPow64(ulong b, ulong e, ulong m) {
            if (m == 1) return 0;
            ulong result = 1;
            b %= m;
            while (e > 0) {
                if ((e & 1) == 1) result = result * b % m;
                e >>= 1;
                b = b * b % m;
            }
            return result;
        }
        // Popcount (population count / Hamming weight)
        public static int PopCount(uint v) {
            v = v - ((v >> 1) & 0x55555555u);
            v = (v & 0x33333333u) + ((v >> 2) & 0x33333333u);
            return (int)((((v + (v >> 4)) & 0x0F0F0F0Fu) * 0x01010101u) >> 24);
        }
        public static int PopCount64(ulong v) => PopCount((uint)v) + PopCount((uint)(v >> 32));
        // Alias used by some algorithm files instead of PopCount
        public static int PopCountFast(uint v) => PopCount(v);
        public static int PopCountFast(int v) => PopCount((uint)v);
        public static int PopCountFast(ulong v) => PopCount64(v);
        // Byte extraction from multi-byte values
        public static byte GetByte(uint v, int index) => (byte)(v >> (index * 8));
        public static byte GetByte(ulong v, int index) => (byte)(v >> (index * 8));
        public static byte GetByte(int v, int index) => (byte)(v >> (index * 8));
        public static byte GetByte(long v, int index) => (byte)(v >> (index * 8));
        // SetByte - set byte at position
        public static uint SetByte(uint v, int index, byte b) => (v & ~(0xFFu << (index * 8))) | ((uint)b << (index * 8));
        public static ulong SetByte(ulong v, int index, byte b) => (v & ~(0xFFuL << (index * 8))) | ((ulong)b << (index * 8));
        // GetBit/SetBit - single-bit extraction/insertion (mirrors OpCodes.js
        // GetBit/SetBit). Overloaded across the numeric types algorithm code
        // actually calls these with (uint/int/byte source values, uint/int/
        // byte/bool bit values from array elements or literals) so callers
        // never need explicit casts - GetBit returns uint (assignable
        // directly to a uint[] element and explicitly castable to byte),
        // SetBit returns int (assignable directly to an int local and usable
        // as an array index, which uint is not without a cast).
        public static uint GetBit(uint value, int bitIndex) => (value >> bitIndex) & 1u;
        public static uint GetBit(int value, int bitIndex) => GetBit((uint)value, bitIndex);
        public static uint GetBit(byte value, int bitIndex) => GetBit((uint)value, bitIndex);
        public static uint GetBit(long value, int bitIndex) => (uint)((value >> bitIndex) & 1L);
        public static uint GetBit(ulong value, int bitIndex) => (uint)((value >> bitIndex) & 1uL);
        public static int SetBit(int value, int bitIndex, bool bitValue) => bitValue ? (value | (1 << bitIndex)) : (value & ~(1 << bitIndex));
        public static int SetBit(int value, int bitIndex, int bitValue) => SetBit(value, bitIndex, bitValue != 0);
        public static int SetBit(int value, int bitIndex, uint bitValue) => SetBit(value, bitIndex, bitValue != 0);
        public static int SetBit(int value, int bitIndex, byte bitValue) => SetBit(value, bitIndex, bitValue != 0);
        public static uint SetBit(uint value, int bitIndex, bool bitValue) => bitValue ? (value | (1u << bitIndex)) : (value & ~(1u << bitIndex));
        public static uint SetBit(uint value, int bitIndex, int bitValue) => SetBit(value, bitIndex, bitValue != 0);
        public static uint SetBit(uint value, int bitIndex, uint bitValue) => SetBit(value, bitIndex, bitValue != 0);
        public static uint SetBit(uint value, int bitIndex, byte bitValue) => SetBit(value, bitIndex, bitValue != 0);
        // BytesToChars - a string whose char codes are the byte values
        public static string BytesToChars(byte[] bytes) => new string(bytes.Select(b => (char)b).ToArray());
        // RotL64_HL/RotR64_HL - rotate a 64-bit value held as high and low words
        public static (uint H, uint L) RotL64_HL(uint high, uint low, int n) {
            var v = (((ulong)high << 32) | low);
            n &= 63;
            v = n == 0 ? v : (v << n) | (v >> (64 - n));
            return ((uint)(v >> 32), (uint)v);
        }
        public static (uint H, uint L) RotR64_HL(uint high, uint low, int n) => RotL64_HL(high, low, (64 - (n & 63)) & 63);
        // ReverseBits
        public static byte ReverseBits(byte b) {
            b = (byte)(((b & 0xF0) >> 4) | ((b & 0x0F) << 4));
            b = (byte)(((b & 0xCC) >> 2) | ((b & 0x33) << 2));
            b = (byte)(((b & 0xAA) >> 1) | ((b & 0x55) << 1));
            return b;
        }
        public static uint ReverseBits(uint v) {
            v = ((v >> 1) & 0x55555555u) | ((v & 0x55555555u) << 1);
            v = ((v >> 2) & 0x33333333u) | ((v & 0x33333333u) << 2);
            v = ((v >> 4) & 0x0F0F0F0Fu) | ((v & 0x0F0F0F0Fu) << 4);
            v = ((v >> 8) & 0x00FF00FFu) | ((v & 0x00FF00FFu) << 8);
            return (v >> 16) | (v << 16);
        }
        public static ulong ReverseBits(ulong v) {
            return ((ulong)ReverseBits((uint)(v >> 32))) | ((ulong)ReverseBits((uint)v) << 32);
        }
        // ReverseBytes
        public static ushort ReverseBytes(ushort v) => (ushort)((v >> 8) | (v << 8));
        public static uint ReverseBytes(uint v) {
            return ((v >> 24) & 0xFF) | ((v >> 8) & 0xFF00) | ((v << 8) & 0xFF0000) | (v << 24);
        }
        public static ulong ReverseBytes(ulong v) {
            return ((ulong)ReverseBytes((uint)(v >> 32))) | ((ulong)ReverseBytes((uint)v) << 32);
        }
        // Fixed-width 32-bit bitwise/arithmetic ops (mirrors OpCodes.js's Xor32/And32/
        // Or32/Not32/Add32/Sub32/Mul32) - added because dozens of algorithm files call
        // these directly rather than through AndN/OrN/XorN/NotN (BigInt-oriented) or the
        // RotL32-style helpers already stubbed above. Both int and uint overloads are
        // provided since call sites mix array-element uint operands with int literal/
        // local operands depending on the source file's own typing.
        public static uint Xor32(uint a, uint b) => a ^ b;
        public static uint Xor32(int a, int b) => (uint)(a ^ b);
        public static uint And32(uint a, uint b) => a & b;
        public static uint And32(int a, int b) => (uint)(a & b);
        public static uint Or32(uint a, uint b) => a | b;
        public static uint Or32(int a, int b) => (uint)(a | b);
        public static uint Not32(uint a) => ~a;
        public static uint Not32(int a) => (uint)(~a);
        public static uint Add32(uint a, uint b) => unchecked(a + b);
        public static uint Add32(int a, int b) => unchecked((uint)(a + b));
        public static uint Sub32(uint a, uint b) => unchecked(a - b);
        public static uint Sub32(int a, int b) => unchecked((uint)(a - b));
        public static uint Mul32(uint a, uint b) => unchecked(a * b);
        public static uint Mul32(int a, int b) => unchecked((uint)(a * b));
        // Fixed-width 8/16-bit shift and bitwise ops (mirrors OpCodes.js's Shl8/Shr8/
        // And8/Or8/Xor8/Shl16/Shr16). byte/ushort overloads match the JSDoc-declared
        // uint8/uint16 signatures; uint overloads cover the common case of a uint[]-typed
        // array element (e.g. a permutation table entry) being shifted/masked directly.
        public static byte Shl8(byte value, int positions) => (byte)((value << positions) & 0xFF);
        public static byte Shl8(uint value, int positions) => Shl8((byte)value, positions);
        public static byte Shr8(byte value, int positions) => (byte)((value >> positions) & 0xFF);
        public static byte Shr8(uint value, int positions) => Shr8((byte)value, positions);
        public static byte And8(byte a, byte b) => (byte)(a & b);
        public static byte And8(uint a, uint b) => And8((byte)a, (byte)b);
        public static byte Or8(byte a, byte b) => (byte)(a | b);
        public static byte Or8(uint a, uint b) => Or8((byte)a, (byte)b);
        public static byte Xor8(byte a, byte b) => (byte)(a ^ b);
        public static byte Xor8(uint a, uint b) => Xor8((byte)a, (byte)b);
        public static ushort Shl16(ushort value, int positions) => (ushort)((value << positions) & 0xFFFF);
        public static ushort Shl16(uint value, int positions) => Shl16((ushort)value, positions);
        public static ushort Shr16(ushort value, int positions) => (ushort)((value >> positions) & 0xFFFF);
        public static ushort Shr16(uint value, int positions) => Shr16((ushort)value, positions);
        public static ushort And16(ushort a, ushort b) => (ushort)(a & b);
        public static ushort Or16(ushort a, ushort b) => (ushort)(a | b);
        public static ushort Xor16(ushort a, ushort b) => (ushort)(a ^ b);
        // Truncating scalar converters (mirrors OpCodes.js's ToByte/ToInt/ToUint16/ToWord)
        public static byte ToByte(int value) => (byte)(value & 0xFF);
        public static byte ToByte(uint value) => (byte)(value & 0xFF);
        public static byte ToByte(long value) => (byte)(value & 0xFF);
        public static byte ToByte(ulong value) => (byte)(value & 0xFF);
        public static byte ToByte(double value) => (byte)((long)value & 0xFF);
        public static int ToInt(dynamic value) => (int)value;
        public static ushort ToUint16(dynamic value) => (ushort)(long)value;
        public static ushort ToWord(dynamic value) => (ushort)(long)value;
        public static short ToShort(long value) => (short)(value & 0xFFFF);
        public static System.Numerics.BigInteger ToLong(System.Numerics.BigInteger value) => (long)(ulong)(value & ulong.MaxValue);
        // [high32, low32] pairs from 64-bit hex strings (an optional 0x prefix is stripped)
        public static uint[][] CreateUint64ArrayFromHex(string[] hexValues) {
            var result = new uint[hexValues.Length][];
            for (var i = 0; i < hexValues.Length; ++i) {
                var hex = hexValues[i];
                if (hex.StartsWith("0x") || hex.StartsWith("0X")) hex = hex.Substring(2);
                hex = hex.PadLeft(16, '0');
                if (hex.Length != 16) throw new System.ArgumentException("CreateUint64ArrayFromHex: Hex string must represent 64-bit value: " + hexValues[i]);
                result[i] = new uint[] { System.Convert.ToUInt32(hex.Substring(0, 8), 16), System.Convert.ToUInt32(hex.Substring(8, 8), 16) };
            }
            return result;
        }
        // OpCodes.UInt64: 64-bit values as [high32, low32] pairs
        public static class UInt64 {
            static ulong Of(uint[] a) => ((ulong)a[0] << 32) | a[1];
            static uint[] To(ulong v) => new uint[] { (uint)(v >> 32), (uint)v };
            public static uint[] Create(long high, long low) => new uint[] { (uint)high, (uint)low };
            public static uint[] FromBytes(byte[] bytes) {
                var padded = new byte[8];
                System.Array.Copy(bytes, 0, padded, 8 - System.Math.Min(8, bytes.Length), System.Math.Min(8, bytes.Length));
                return To(System.Buffers.Binary.BinaryPrimitives.ReadUInt64BigEndian(padded));
            }
            public static byte[] ToBytes(uint[] a) {
                var bytes = new byte[8];
                System.Buffers.Binary.BinaryPrimitives.WriteUInt64BigEndian(bytes, Of(a));
                return bytes;
            }
            public static uint[] Add(uint[] a, uint[] b) => To(Of(a) + Of(b));
            public static uint[] Sub(uint[] a, uint[] b) => To(Of(a) - Of(b));
            public static uint[] Mul(uint[] a, uint[] b) => To(Of(a) * Of(b));
            public static uint[] Rotr(uint[] a, int n) => n == 0 ? a : To(System.Numerics.BitOperations.RotateRight(Of(a), n % 64));
            public static uint[] Rotl(uint[] a, int n) => n == 0 ? a : To(System.Numerics.BitOperations.RotateLeft(Of(a), n % 64));
            public static uint[] Shr(uint[] a, int n) => n == 0 ? a : To(Of(a) >> n);
            public static uint[] Shl(uint[] a, int n) => n == 0 ? a : To(Of(a) << n);
            public static uint[] Xor(uint[] a, uint[] b) => new uint[] { a[0] ^ b[0], a[1] ^ b[1] };
            public static uint[] And(uint[] a, uint[] b) => new uint[] { a[0] & b[0], a[1] & b[1] };
            public static uint[] Or(uint[] a, uint[] b) => new uint[] { a[0] | b[0], a[1] | b[1] };
            public static uint[] Not(uint[] a) => new uint[] { ~a[0], ~a[1] };
            public static uint[] Clone(uint[] a) => new uint[] { a[0], a[1] };
        }
        // Generic array copy (mirrors OpCodes.js's CopyArray) - works for any element
        // type (byte[], uint[], ...), unlike the byte[]-specific helpers above.
        public static T[] CopyArray<T>(T[] arr) => arr == null ? null : (T[])arr.Clone();
        public static bool ArraysEqual<T>(T[] a, T[] b) {
            if (a == null || b == null) return a == b;
            if (a.Length != b.Length) return false;
            for (int i = 0; i < a.Length; ++i) if (!System.Collections.Generic.EqualityComparer<T>.Default.Equals(a[i], b[i])) return false;
            return true;
        }
        // Alias used by some algorithm files instead of ArraysEqual
        public static bool CompareArrays<T>(T[] a, T[] b) => ArraysEqual(a, b);
        public static byte[] XorArrayWithByte(byte[] array, byte value) {
            var result = new byte[array.Length];
            for (int i = 0; i < array.Length; ++i) result[i] = (byte)(array[i] ^ value);
            return result;
        }
        // Arbitrary-precision (BigInt-equivalent) shift/rotate ops - mirrors OpCodes.js's
        // ShiftLn/ShiftRn/RotL64n/RotR64n, used by algorithms working with values wider
        // than 64 bits (e.g. GHASH-style 128-bit lanes) via System.Numerics.BigInteger.
        public static System.Numerics.BigInteger ShiftLn(System.Numerics.BigInteger value, int positions) => value << positions;
        public static System.Numerics.BigInteger ShiftRn(System.Numerics.BigInteger value, int positions) => value >> positions;
        public static System.Numerics.BigInteger RotL64n(System.Numerics.BigInteger value, int positions) {
            var mask64 = (System.Numerics.BigInteger.One << 64) - 1;
            value &= mask64;
            positions &= 63;
            if (positions == 0) return value;
            return ((value << positions) | (value >> (64 - positions))) & mask64;
        }
        public static System.Numerics.BigInteger RotR64n(System.Numerics.BigInteger value, int positions) {
            var mask64 = (System.Numerics.BigInteger.One << 64) - 1;
            value &= mask64;
            positions &= 63;
            if (positions == 0) return value;
            return ((value >> positions) | (value << (64 - positions))) & mask64;
        }
        public static System.Numerics.BigInteger RotL128n(System.Numerics.BigInteger value, int positions) {
            var mask128 = (System.Numerics.BigInteger.One << 128) - 1;
            value &= mask128;
            positions &= 127;
            if (positions == 0) return value;
            return ((value << positions) | (value >> (128 - positions))) & mask128;
        }
        public static System.Numerics.BigInteger RotR128n(System.Numerics.BigInteger value, int positions) {
            var mask128 = (System.Numerics.BigInteger.One << 128) - 1;
            value &= mask128;
            positions &= 127;
            if (positions == 0) return value;
            return ((value >> positions) | (value << (128 - positions))) & mask128;
        }
        // Arithmetic (sign-preserving) right shift for 32-bit signed values - mirrors
        // OpCodes.js's Shr32Signed, distinct from the logical Shr32 above.
        public static int Shr32Signed(int value, int positions) => value >> positions;
        // Byte-string conversion (mirrors OpCodes.js's BytesToAnsi - Latin1/ISO-8859-1)
        public static string BytesToAnsi(byte[] bytes) => System.Text.Encoding.Latin1.GetString(bytes);
        // High 32 bits of a 32x32 -> 64-bit unsigned multiplication (mirrors OpCodes.js's
        // MulHi32, used by counter-based PRNGs like Philox) - a plain ulong widening
        // multiply is exact and far simpler than OpCodes.js's 16-bit-split algorithm
        // (needed there only because JS numbers lose precision past 2^53).
        public static uint MulHi32(uint a, uint b) => (uint)(((ulong)a * b) >> 32);
        // Arbitrary-precision bit extraction/insertion (mirrors OpCodes.js's GetBitN/
        // SetBitN) and modular arithmetic (MulModN/SquareModN/ModPowN/GcdN/BitCountN),
        // used by BigInteger-modulus RNGs like Blum-Blum-Shub/Blum-Micali - straight
        // ports of the BigInt originals.
        public static System.Numerics.BigInteger GetBitN(System.Numerics.BigInteger value, int bitIndex) => (value >> bitIndex) & 1;
        public static System.Numerics.BigInteger SetBitN(System.Numerics.BigInteger value, int bitIndex, System.Numerics.BigInteger bitValue) {
            var mask = System.Numerics.BigInteger.One << bitIndex;
            return ((bitValue & 1) != 0) ? (value | mask) : (value & ~mask);
        }
        public static System.Numerics.BigInteger MulModN(System.Numerics.BigInteger a, System.Numerics.BigInteger b, System.Numerics.BigInteger m) => ((a % m) * (b % m)) % m;
        public static System.Numerics.BigInteger SquareModN(System.Numerics.BigInteger a, System.Numerics.BigInteger m) {
            var reduced = a % m;
            return (reduced * reduced) % m;
        }
        public static System.Numerics.BigInteger ModPowN(System.Numerics.BigInteger baseValue, System.Numerics.BigInteger exp, System.Numerics.BigInteger m) {
            if (m == 1) return 0;
            if (exp == 0) return 1;
            System.Numerics.BigInteger result = 1;
            baseValue %= m;
            while (exp > 0) {
                if ((exp & 1) == 1) result = (result * baseValue) % m;
                exp >>= 1;
                baseValue = (baseValue * baseValue) % m;
            }
            return result;
        }
        public static System.Numerics.BigInteger GcdN(System.Numerics.BigInteger a, System.Numerics.BigInteger b) {
            a = a < 0 ? -a : a;
            b = b < 0 ? -b : b;
            while (b != 0) {
                var temp = b;
                b = a % b;
                a = temp;
            }
            return a;
        }
        public static System.Numerics.BigInteger ModN(System.Numerics.BigInteger a, System.Numerics.BigInteger m) {
            if (m <= 0) throw new System.ArgumentOutOfRangeException(nameof(m), "ModN requires a positive modulus");
            var r = a % m;
            return r < 0 ? r + m : r;
        }
        public static System.Numerics.BigInteger ModInverseN(System.Numerics.BigInteger a, System.Numerics.BigInteger m) {
            System.Numerics.BigInteger oldR = ModN(a, m), r = m, oldS = 1, s = 0;
            while (r != 0) {
                var q = System.Numerics.BigInteger.Divide(oldR, r);
                (oldR, r) = (r, oldR - q * r);
                (oldS, s) = (s, oldS - q * s);
            }
            if (oldR != 1) throw new System.ArgumentException("ModInverseN: value has no inverse modulo m");
            return ModN(oldS, m);
        }
        public static int BitCountN(System.Numerics.BigInteger value) {
            if (value == 0) return 1;
            value = value < 0 ? -value : value;
            int count = 0;
            while (value > 0) {
                ++count;
                value >>= 1;
            }
            return count;
        }
        // ========================[ CS0117 STUB GAP-FILL ]========================
        // The methods below mirror real OpCodes.js helpers (or, where noted, a
        // documented-but-never-implemented placeholder) that several algorithm files
        // call but that the embedded stub above never defined - every such call site
        // was a hard CS0117 ("no definition for ...") with no way to even reach the
        // rest of the file's errors. Added as a batch once several algorithms (hotp/
        // totp/sp800-108-*/aes-ccm/blake/gcm/3way/dsfmt/...) all hit the same class of
        // gap; each one below is a direct C# port of OpCodes.js's own JS body (same
        // file, function of the same name) unless the comment says otherwise.

        // HMAC has NO counterpart in OpCodes.js at all - hotp.js/totp.js/sp800-108-*.js
        // only ever probe 'OpCodes && OpCodes.HMAC' as a last-resort fallback AFTER a
        // Node 'require('crypto')' attempt (which always succeeds in real JS, so this
        // branch is dead code there); the transpiler drops the 'require'-based branch
        // entirely (no Node crypto equivalent) and re-emits the OpCodes fallback as the
        // only remaining path, so it must be a real, working implementation here rather
        // than the "never actually reachable" JS original. Declared 'dynamic' (not
        // byte[]) because callers disagree on the array's declared element type -
        // hotp.js's '_hmacSHA1' returns 'uint[]' (its 20-byte result is bit-masked
        // against uint literals), totp.js's '_hmac' returns 'byte[]' - a fixed byte[]
        // return type would hard-fail one of the two with CS0029; 'dynamic' lets the
        // compiler defer to each call site's own declared return type instead.
        public static dynamic HMAC(byte[] key, byte[] message, string hashName) {
            var normalized = (hashName ?? "SHA-1").Replace("-", "").ToUpperInvariant();
            using (var hmac = CreateHmacAlgorithm(normalized, key))
                return hmac.ComputeHash(message);
        }
        private static System.Security.Cryptography.HMAC CreateHmacAlgorithm(string normalizedName, byte[] key) {
            switch (normalizedName) {
                case "MD5": return new System.Security.Cryptography.HMACMD5(key);
                case "SHA1": return new System.Security.Cryptography.HMACSHA1(key);
                case "SHA384": return new System.Security.Cryptography.HMACSHA384(key);
                case "SHA512": return new System.Security.Cryptography.HMACSHA512(key);
                case "SHA256":
                default: return new System.Security.Cryptography.HMACSHA256(key);
            }
        }
        // ArraySlice is CreateArray/SliceArray's own OpCodes.js name for the same
        // "safe slice" operation SliceArray already implements above (generic T[]
        // overload) - just an alias under the real OpCodes.js name.
        public static T[] ArraySlice<T>(T[] arr, int start, int end) => SliceArray(arr, start, end);
        // CreateArray - mirrors OpCodes.js's CreateArray(length, value): a fixed-size
        // array pre-filled with 'value' (defaults to 0).
        public static byte[] CreateArray(uint length, byte value = 0) {
            var arr = new byte[length];
            if (value != 0) for (int i = 0; i < arr.Length; ++i) arr[i] = value;
            return arr;
        }
        // SetGrow - a JavaScript store by index: grows the array to hold the index
        public static T SetGrow<T>(ref T[] arr, int index, T value) {
            if (arr == null) arr = new T[index + 1];
            else if (index >= arr.Length) Array.Resize(ref arr, index + 1);
            arr[index] = value;
            return value;
        }
        // Grown - the array grown to hold the index (itself when it already does)
        // arr.length = n: the first n elements kept, default past the old end
        public static T[] Resized<T>(T[] arr, int length) {
            if (arr == null) return new T[length];
            Array.Resize(ref arr, length);
            return arr;
        }
        public static T[] Grown<T>(T[] arr, int index) {
            if (arr == null) return new T[index + 1];
            if (index >= arr.Length) Array.Resize(ref arr, index + 1);
            return arr;
        }
        // Stored - the array, grown to hold the index, with the value stored there
        // (for a field store whose index has a side effect, evaluated once)
        public static T[] Stored<T>(T[] arr, int index, T value) {
            arr = Grown(arr, index);
            arr[index] = value;
            return arr;
        }
        public static T[] CreateArray<T>(int length, T value) {
            var arr = new T[length];
            Array.Fill(arr, value);
            return arr;
        }
        // Split64 - mirrors OpCodes.js's Split64(value): splits a 64-bit unsigned value
        // into its high/low 32-bit halves. PascalCase tuple names (High32/Low32) match
        // how CSharpTransformer always emits tuple member access for JSDoc-declared
        // '{high32, low32}' tuple returns (see createTupleType).
        public static (uint High32, uint Low32) Split64(ulong value) =>
            (unchecked((uint)(value >> 32)), unchecked((uint)value));
        // AddMod/SubMod - mirror OpCodes.js's own (a % m ± b % m) % m bodies exactly,
        // including the JS 'SubMod''s "+ m" guard against a negative intermediate.
        public static int AddMod(int a, int b, int m) => ((a % m) + (b % m)) % m;
        public static int SubMod(int a, int b, int m) => ((a % m) - (b % m) + m) % m;
        // XOR32 has no OpCodes.js counterpart (only gcm.js calls it) - a plain 32-bit
        // XOR, same semantics as the existing XorN above under the name gcm.js expects.
        public static uint XOR32(uint a, uint b) => a ^ b;
        // BytesToWords32BE/Words32ToBytesBE - mirror OpCodes.js's own byte<->word
        // big-endian packing loops (built from Pack32BE/Unpack32BE, already above).
        public static uint[] BytesToWords32BE(byte[] bytes) {
            int wordCount = (bytes.Length + 3) / 4;
            var words = new uint[wordCount];
            for (int i = 0; i < wordCount; ++i) {
                int b = i * 4;
                byte b0 = b < bytes.Length ? bytes[b] : (byte)0;
                byte b1 = b + 1 < bytes.Length ? bytes[b + 1] : (byte)0;
                byte b2 = b + 2 < bytes.Length ? bytes[b + 2] : (byte)0;
                byte b3 = b + 3 < bytes.Length ? bytes[b + 3] : (byte)0;
                words[i] = Pack32BE(b0, b1, b2, b3);
            }
            return words;
        }
        public static byte[] Words32ToBytesBE(uint[] words) {
            var bytes = new byte[words.Length * 4];
            for (int i = 0; i < words.Length; ++i) {
                var b = Unpack32BE(words[i]);
                bytes[i * 4] = b[0]; bytes[i * 4 + 1] = b[1]; bytes[i * 4 + 2] = b[2]; bytes[i * 4 + 3] = b[3];
            }
            return bytes;
        }
        // ========================[ 64-BIT [HIGH,LOW]-PAIR HELPERS (BLAKE) ]========================
        // Direct ports of OpCodes.js's own Add3L64/Add3H64/Add64_HL/RotR64_HL/Swap64_HL/
        // Xor64_HL - used by blake.js's 64-bit G-function mixing, which keeps 64-bit
        // words as separate 32-bit HIGH/LOW halves (no native 64-bit ops) exactly like
        // OpCodes.js does for the same reason (JS's 53-bit safe-integer limit).
        // Add3L64 returns 'long' (not 'int'/'uint') - CSHARP_OPCODES_SIGNATURE_OVERRIDES
        // in CSharpTransformer.js forces the SAME 'long' type onto both the local
        // variable holding this result AND Add3H64's first parameter; three unsigned
        // 32-bit values can sum past 2^32 (up to ~3*2^32), so the carry into the high
        // word only survives if the intermediate sum is never truncated back to 32
        // bits anywhere along that path.
        public static long Add3L64(int al, int bl, int cl) => (long)(uint)al + (uint)bl + (uint)cl;
        public static uint Add3H64(long lowSum, int ah, int bh, int ch) =>
            unchecked((uint)((uint)ah + (uint)bh + (uint)ch + (uint)(lowSum >> 32)));
        public static (uint H, uint L) Add64_HL(int ah, int al, int bh, int bl) {
            long l = (uint)al + (uint)bl;
            uint h = unchecked((uint)((uint)ah + (uint)bh + (uint)(l >> 32)));
            return (h, unchecked((uint)l));
        }
        public static (uint H, uint L) RotR64_HL(int high, int low, int n) {
            uint h = unchecked((uint)high), l = unchecked((uint)low);
            n &= 63;
            if (n == 0) return (h, l);
            if (n == 32) return (l, h);
            if (n < 32) return ((h >> n) | (l << (32 - n)), (l >> n) | (h << (32 - n)));
            n -= 32;
            return ((l >> n) | (h << (32 - n)), (h >> n) | (l << (32 - n)));
        }
        public static (uint H, uint L) Swap64_HL(int high, int low) => (unchecked((uint)low), unchecked((uint)high));
        public static (uint H, uint L) Xor64_HL(int ah, int al, int bh, int bl) =>
            (unchecked((uint)(ah ^ bh)), unchecked((uint)(al ^ bl)));
        // EncodeMsgLength64LE - mirrors OpCodes.js's own Split64 + Unpack32LE-based body.
        public static byte[] EncodeMsgLength64LE(ulong bitLength) {
            var split = Split64(bitLength);
            var low = Unpack32LE(split.Low32);
            var high = Unpack32LE(split.High32);
            var result = new byte[8];
            System.Array.Copy(low, 0, result, 0, 4);
            System.Array.Copy(high, 0, result, 4, 4);
            return result;
        }
        // GCMIncrement/GHashMul - direct ports of OpCodes.js's own 16-byte GCM counter
        // increment and GHASH carry-less (GF(2^128)) multiplication bodies.
        public static byte[] GCMIncrement(byte[] counter) {
            if (counter == null || counter.Length != 16) throw new System.Exception("GCMIncrement requires 16-byte counter");
            int carry = 1;
            for (int i = 15; i >= 12; --i) {
                int sum = counter[i] + carry;
                counter[i] = unchecked((byte)(sum & 0xFF));
                carry = sum >> 8;
            }
            return counter;
        }
        public static byte[] GHashMul(byte[] x, byte[] y) {
            if (x == null || x.Length != 16 || y == null || y.Length != 16)
                throw new System.Exception("GHashMul requires 16-byte arrays");
            var z = new byte[16];
            var v = (byte[])y.Clone();
            for (int i = 0; i < 16; ++i) {
                byte xi = x[i];
                for (int j = 7; j >= 0; --j) {
                    if ((xi & (1 << j)) != 0)
                        for (int k = 0; k < 16; ++k) z[k] = unchecked((byte)(z[k] ^ v[k]));
                    byte lsb = unchecked((byte)(v[15] & 1));
                    for (int k = 15; k >= 1; --k) v[k] = unchecked((byte)((v[k] >> 1) | ((v[k - 1] & 1) << 7)));
                    v[0] = unchecked((byte)(v[0] >> 1));
                    if (lsb != 0) v[0] = unchecked((byte)(v[0] ^ 0xE1));
                }
            }
            return z;
        }
        // DoubleToBytes - OpCodes.js's own body is a documented no-op placeholder
        // ("this placeholder returns zero bytes... In C#: return
        // BitConverter.GetBytes(value)" - its own comment names this exact
        // implementation as the intended real one), so port the intended behavior
        // rather than the JS placeholder's always-zero bytes. IEEE-754 little-endian,
        // matching BytesToDouble's own little-endian expectation.
        public static byte[] DoubleToBytes(double value) {
            var bytes = System.BitConverter.GetBytes(value);
            if (!System.BitConverter.IsLittleEndian) System.Array.Reverse(bytes);
            return bytes;
        }
        // CreateBitStream - mirrors OpCodes.js's factory of the same name; see the
        // BitStream class above (declared alongside TestCase/KeySize) for the real
        // port of OpCodes.js's _BitStream implementation.
        public static BitStream CreateBitStream(byte[] initialBytes = null) => new BitStream(initialBytes);
        // MASK32 - special/3way.js is the only caller ('OpCodes.AndN(OpCodes.Shl32(1,
        // round - 1), OpCodes.MASK32)'); real OpCodes.js has NO such constant, so in JS
        // this reads 'undefined', which '&' (AndN's plain 'a & b' body) coerces to 0 per
        // ToInt32(undefined) === 0, forcing that AND to always be 0 - the same "missing
        // OpCodes constant silently becomes 0" quirk already documented in
        // PythonTransformer.js's '_OpCodesMeta.__getattr__'. Declaring the constant as 0
        // (not the "obvious" 0xFFFFFFFF a mask name suggests) reproduces that exact
        // quirk instead of changing 3way.js's round-key schedule behavior.
        public const uint MASK32 = 0u;
    }

    // Global helper functions (without OpCodes prefix)
    public static class Helpers
    {
        public static byte[] XorArrays(byte[] a, byte[] b) => OpCodes.XorArrays(a, b);
        public static byte[] ConcatArrays(byte[] a, byte[] b) => OpCodes.ConcatArrays(a, b);
        public static byte[] SliceArray(byte[] arr, int start, int end) => OpCodes.SliceArray(arr, start, end);
        public static T[] SliceArray<T>(T[] arr, int start, int end) => OpCodes.SliceArray(arr, start, end);
        public static uint RotL32(uint v, int n) => OpCodes.RotL32(v, n);
        public static uint RotR32(uint v, int n) => OpCodes.RotR32(v, n);
        public static ulong RotL64(ulong v, int n) => OpCodes.RotL64(v, n);
        public static ulong RotR64(ulong v, int n) => OpCodes.RotR64(v, n);
    }

    // Fountain-code foundation library (mirrors algorithms/ecc/fountain-foundation.data.js) -
    // GF(2^m) arithmetic, sparse matrices, bipartite graphs, degree distributions, a seeded
    // LCG RNG and a tiny profiler, shared by the LT/Raptor/RaptorQ/BATS/Tornado/Online-code
    // family. Those files require() this as a sibling .data.js module and destructure it
    // off their UMD factory's extra parameter (e.g. const { SeededRandom, ... } =
    // FountainFoundation;) - a single-file transpile can't see across that require(), so
    // CSharpTransformer's transformVariableDeclaration skips the resulting phantom
    // _destructure_N/per-name fields (see unresolvedDestructureTemps) and every usage
    // instead resolves directly to these always-available stub classes, exactly like OpCodes.
    public class GaloisField
    {
        public int P { get; set; }
        public int M { get; set; }
        public int Size { get; set; }
        public int Primitive { get; set; }
        public int[] ExpTable { get; set; }
        public int[] LogTable { get; set; }

        // Dimension/count parameters across this whole foundation-library stub file are
        // widened to long (rather than int) purely so that whichever numeric type
        // CSharpTransformer happened to infer for the caller's local (int/uint/long all
        // implicitly widen to long, but not vice versa) always type-checks at the call site
        // without needing per-call-site cast insertion (CS1503) - internal array allocation
        // still narrows back to int since C# array lengths can't be wider than that anyway.
        public GaloisField(long p = 2, long m = 8)
        {
            P = (int)p; M = (int)m;
            Size = (int)Math.Pow(p, m);
            Primitive = FindPrimitive();
            BuildTables();
        }

        private int FindPrimitive()
        {
            if (P == 2 && M == 8) return 0x11D;
            throw new Exception($"Primitive polynomial not defined for GF({P}^{M})");
        }

        private void BuildTables()
        {
            ExpTable = new int[Size];
            LogTable = new int[Size];
            int x = 1;
            for (int i = 0; i < Size - 1; i++)
            {
                ExpTable[i] = x;
                LogTable[x] = i;
                x = PrimitiveMultiply(x, 2);
            }
        }

        private int PrimitiveMultiply(int a, int b)
        {
            int result = 0;
            while (b > 0)
            {
                if ((b & 1) != 0) result ^= a;
                a <<= 1;
                if ((a & Size) != 0) a ^= Primitive;
                b >>= 1;
            }
            return result;
        }

        public int Add(int a, int b) => a ^ b;
        public int Subtract(int a, int b) => Add(a, b);
        public int Multiply(int a, int b)
        {
            if (a == 0 || b == 0) return 0;
            return ExpTable[(LogTable[a] + LogTable[b]) % (Size - 1)];
        }
        public int Divide(int a, int b)
        {
            if (b == 0) throw new Exception("Division by zero in Galois Field");
            if (a == 0) return 0;
            return ExpTable[(LogTable[a] - LogTable[b] + Size - 1) % (Size - 1)];
        }
        public int Power(int a, int exp)
        {
            if (exp == 0) return 1;
            if (a == 0) return 0;
            return ExpTable[(LogTable[a] * exp) % (Size - 1)];
        }
        public int Inverse(int a)
        {
            if (a == 0) throw new Exception("Cannot invert zero in Galois Field");
            return ExpTable[Size - 1 - LogTable[a]];
        }
    }

    public class SparseMatrix
    {
        public int Rows { get; set; }
        public int Cols { get; set; }
        private readonly Dictionary<string, int> data = new Dictionary<string, int>();
        private readonly HashSet<int>[] rowNonZeros;
        private readonly HashSet<int>[] colNonZeros;

        // A JavaScript number argument may be a double (a computed size): truncated
        public SparseMatrix(double rows, double cols) : this((long)rows, (long)cols) { }
        public SparseMatrix(long rows, long cols)
        {
            Rows = (int)rows; Cols = (int)cols;
            rowNonZeros = new HashSet<int>[Rows];
            for (int i = 0; i < Rows; i++) rowNonZeros[i] = new HashSet<int>();
            colNonZeros = new HashSet<int>[Cols];
            for (int i = 0; i < Cols; i++) colNonZeros[i] = new HashSet<int>();
        }

        public int Get(long row, long col)
        {
            var key = row + "," + col;
            return data.TryGetValue(key, out var v) ? v : 0;
        }

        public void Set(double row, double col, double value) => Set((long)row, (long)col, (long)value);
        public void Set(long row, long col, long value)
        {
            var key = row + "," + col;
            int r = (int)row, c = (int)col;
            if (value == 0)
            {
                data.Remove(key);
                rowNonZeros[r].Remove(c);
                colNonZeros[c].Remove(r);
            }
            else
            {
                data[key] = (int)value;
                rowNonZeros[r].Add(c);
                colNonZeros[c].Add(r);
            }
        }

        public int GetRowDegree(long row) => rowNonZeros[(int)row].Count;
        public int GetColDegree(long col) => colNonZeros[(int)col].Count;
        public int NonZeroCount() => data.Count;
        public int[] GetRowNonZeros(long row) => rowNonZeros[(int)row].ToArray();
        public int[] GetColNonZeros(long col) => colNonZeros[(int)col].ToArray();

        public void XorRow(long targetRow, long sourceRow)
        {
            foreach (var col in GetRowNonZeros(sourceRow))
            {
                var currentValue = Get(targetRow, col);
                var sourceValue = Get(sourceRow, col);
                Set(targetRow, col, currentValue ^ sourceValue);
            }
        }

        public SparseMatrix Clone()
        {
            var result = new SparseMatrix(Rows, Cols);
            foreach (var kv in data)
            {
                var parts = kv.Key.Split(',');
                result.Set(int.Parse(parts[0]), int.Parse(parts[1]), kv.Value);
            }
            return result;
        }
    }

    public class BipartiteGraph
    {
        public int LeftNodes { get; set; }
        public int RightNodes { get; set; }
        public Dictionary<int, HashSet<int>> Edges { get; set; } = new Dictionary<int, HashSet<int>>();
        public Dictionary<int, HashSet<int>> ReverseEdges { get; set; } = new Dictionary<int, HashSet<int>>();

        public BipartiteGraph(double leftNodes, double rightNodes) : this((long)leftNodes, (long)rightNodes) { }
        public BipartiteGraph(long leftNodes, long rightNodes)
        {
            LeftNodes = (int)leftNodes; RightNodes = (int)rightNodes;
            for (int i = 0; i < RightNodes; i++) Edges[i] = new HashSet<int>();
            for (int i = 0; i < LeftNodes; i++) ReverseEdges[i] = new HashSet<int>();
        }

        public void AddEdge(long leftNode, long rightNode)
        {
            if (leftNode >= LeftNodes || rightNode >= RightNodes)
                throw new Exception("Node index out of bounds");
            int l = (int)leftNode, r = (int)rightNode;
            Edges[r].Add(l);
            ReverseEdges[l].Add(r);
        }

        public void RemoveEdge(long leftNode, long rightNode)
        {
            Edges[(int)rightNode].Remove((int)leftNode);
            ReverseEdges[(int)leftNode].Remove((int)rightNode);
        }

        public int[] GetNeighbors(long rightNode) => Edges[(int)rightNode].ToArray();
        public int[] GetReverseNeighbors(long leftNode) => ReverseEdges[(int)leftNode].ToArray();
        public int GetDegree(long rightNode) => Edges[(int)rightNode].Count;
        public int GetReverseDegree(long leftNode) => ReverseEdges[(int)leftNode].Count;

        public int[] FindDegreeOneNodes()
        {
            var degreeOne = new List<int>();
            for (int i = 0; i < RightNodes; i++)
                if (GetDegree(i) == 1) degreeOne.Add(i);
            return degreeOne.ToArray();
        }

        public BipartiteGraph Clone()
        {
            var result = new BipartiteGraph(LeftNodes, RightNodes);
            for (int rightNode = 0; rightNode < RightNodes; rightNode++)
                foreach (var leftNode in GetNeighbors(rightNode))
                    result.AddEdge(leftNode, rightNode);
            return result;
        }
    }

    public class DegreeDistribution
    {
        public int K { get; set; }
        public DegreeDistribution(double k) : this((long)k) { }
        public DegreeDistribution(long k) { K = (int)k; }

        public double IdealSoliton(long degree)
        {
            if (degree == 1) return 1.0 / K;
            if (degree >= 2 && degree <= K) return 1.0 / (degree * (degree - 1.0));
            return 0;
        }

        public double RobustSoliton(long degree, double c = 0.1, double delta = 0.5)
        {
            var idealProb = IdealSoliton(degree);
            var r = c * Math.Log(K / delta) * Math.Sqrt(K);
            double tau = 0;
            for (int i = 1; i <= K; i++)
            {
                if (i <= K / r) tau += r / (i * K);
                else if (i == Math.Floor(K / r) + 1) tau += r * Math.Log(r / delta) / K;
            }
            double tauDegree = 0;
            if (degree <= K / r) tauDegree = r / (degree * K);
            else if (degree == Math.Floor(K / r) + 1) tauDegree = r * Math.Log(r / delta) / K;
            var beta = idealProb + tauDegree;
            var z = tau + 1.0;
            return beta / z;
        }

        public int SampleDegree(double c = 0.1, double delta = 0.5, SeededRandom rng = null)
        {
            var rand = rng != null ? rng.Next() : new Random().NextDouble();
            double cumulative = 0;
            for (int degree = 1; degree <= K; degree++)
            {
                cumulative += RobustSoliton(degree, c, delta);
                if (rand <= cumulative) return degree;
            }
            return K;
        }

        public double[] BuildCumulativeDistribution(double c = 0.1, double delta = 0.5)
        {
            var cdf = new double[K + 1];
            double cumulative = 0;
            for (int degree = 1; degree <= K; degree++)
            {
                cumulative += RobustSoliton(degree, c, delta);
                cdf[degree] = cumulative;
            }
            return cdf;
        }

        public int SampleDegreeFromCDF(double[] cdf, SeededRandom rng = null)
        {
            var rand = rng != null ? rng.Next() : new Random().NextDouble();
            for (int degree = 1; degree < cdf.Length; degree++)
                if (rand <= cdf[degree]) return degree;
            return K;
        }
    }

    public class SeededRandom
    {
        public double Seed { get; set; }
        public SeededRandom(double seed = 1) { Seed = seed; }

        public double Next()
        {
            Seed = (Seed * 16807) % 2147483647;
            return Seed / 2147483647;
        }

        public int NextInt(int max) => (int)Math.Floor(Next() * max);

        public T[] Shuffle<T>(T[] array)
        {
            var result = (T[])array.Clone();
            for (int i = result.Length - 1; i > 0; i--)
            {
                var j = NextInt(i + 1);
                (result[i], result[j]) = (result[j], result[i]);
            }
            return result;
        }

        public T[] Sample<T>(T[] array, int count)
        {
            if (count > array.Length) throw new Exception("Cannot sample more items than available");
            var shuffled = Shuffle(array);
            return shuffled.Take(count).ToArray();
        }
    }

    public class PerformanceProfiler
    {
        private readonly Dictionary<string, double> timers = new Dictionary<string, double>();
        private readonly Dictionary<string, double> counters = new Dictionary<string, double>();

        public void StartTimer(string name) => timers[name] = Environment.TickCount64;
        public double EndTimer(string name)
        {
            if (!timers.TryGetValue(name, out var start))
                throw new Exception($"Timer {name} was not started");
            var duration = Environment.TickCount64 - start;
            timers.Remove(name);
            return duration;
        }
        public void IncrementCounter(string name, double value = 1) => counters[name] = GetCounter(name) + value;
        public double GetCounter(string name) => counters.TryGetValue(name, out var v) ? v : 0;
        public dynamic GetReport() => new { Counters = counters, ActiveTimers = timers.Keys.ToArray() };
        public void Reset() { timers.Clear(); counters.Clear(); }
    }
}

`;
    // Return: usings first, then stubs, then code without usings
    return usingBlock + '\n\n' + stubs + codeWithoutUsings;
  }

  /**
   * Generate C# test runner code from ILTestRunner node (global property)
   * @param {Object} testRunner - ILTestRunner node with test cases
   * @returns {string} C# test runner code
   */
  generateTestRunner(testRunner) {
    if (!testRunner || !testRunner.tests || testRunner.tests.length === 0) {
      return '';
    }

    const lines = [];
    lines.push('// Auto-generated Test Runner');
    lines.push('public static class TestRunner');
    lines.push('{');
    lines.push('    public static int Main(string[] args)');
    lines.push('    {');
    lines.push('        int passed = 0, failed = 0;');
    lines.push('        Console.WriteLine("Running tests...");');
    lines.push('');

    for (const testGroup of testRunner.tests) {
      const algoClass = testGroup.algorithmClass;
      const instClass = testGroup.instanceClass;

      for (let i = 0; i < testGroup.testCases.length; ++i) {
        const tc = testGroup.testCases[i];
        const desc = tc.description || `Test ${i + 1}`;
        const inputBytes = tc.input ? `new byte[] { ${tc.input.join(', ')} }` : 'new byte[0]';
        const expectedBytes = tc.expected ? `new byte[] { ${tc.expected.join(', ')} }` : 'new byte[0]';

        lines.push(`        // Test: ${desc}`);
        lines.push('        try');
        lines.push('        {');
        lines.push(`            var algo = new ${algoClass}();`);
        lines.push(`            var instance = (${instClass})algo.CreateInstance();`);

        // Set key/iv/nonce if provided
        if (tc.key) {
          lines.push(`            instance.Key = new byte[] { ${tc.key.join(', ')} };`);
        }
        if (tc.iv) {
          lines.push(`            instance.Iv = new byte[] { ${tc.iv.join(', ')} };`);
        }
        if (tc.nonce) {
          lines.push(`            instance.Nonce = new byte[] { ${tc.nonce.join(', ')} };`);
        }

        lines.push(`            byte[] input = ${inputBytes};`);
        lines.push(`            byte[] expected = ${expectedBytes};`);
        lines.push('');
        lines.push('            instance.Feed(input);');
        lines.push('            byte[] actual = instance.Result();');
        lines.push('');
        lines.push('            bool match = actual.Length == expected.Length;');
        lines.push('            if (match)');
        lines.push('            {');
        lines.push('                for (int i = 0; i < actual.Length; ++i)');
        lines.push('                {');
        lines.push('                    if (actual[i] != expected[i]) { match = false; break; }');
        lines.push('                }');
        lines.push('            }');
        lines.push('');
        lines.push('            if (match)');
        lines.push('            {');
        lines.push(`                Console.WriteLine("PASS: ${desc}");`);
        lines.push('                ++passed;');
        lines.push('            }');
        lines.push('            else');
        lines.push('            {');
        lines.push(`                Console.WriteLine("FAIL: ${desc}");`);
        lines.push('                Console.WriteLine("  Expected: " + BitConverter.ToString(expected).Replace("-", ""));');
        lines.push('                Console.WriteLine("  Actual:   " + BitConverter.ToString(actual).Replace("-", ""));');
        lines.push('                ++failed;');
        lines.push('            }');
        lines.push('        }');
        lines.push('        catch (Exception ex)');
        lines.push('        {');
        lines.push(`            Console.WriteLine("ERROR: ${desc} - " + ex.Message);`);
        lines.push('            ++failed;');
        lines.push('        }');
        lines.push('');
      }
    }

    lines.push('        Console.WriteLine();');
    lines.push('        Console.WriteLine($"Results: {passed} passed, {failed} failed");');
    lines.push('        return failed == 0 ? 0 : 1;');
    lines.push('    }');
    lines.push('}');

    return lines.join('\n');
  }
}

// Register the plugin
const csharpPlugin = new CSharpPlugin();
LanguagePlugins.Add(csharpPlugin);

// Export for potential direct use (Node.js environment)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = csharpPlugin;
}

})(); // End of IIFE
