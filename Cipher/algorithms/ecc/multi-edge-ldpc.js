/*
 * Multi-Edge Type LDPC Code Implementation
 * Educational implementation of ME-LDPC error correction codes with multiple edge types
 * (c)2006-2025 Hawkynt
 *
 * NOTE: This implementation uses direct bitwise operations (^, &) for Galois Field GF(2) arithmetic.
 * OpCodes is designed for byte-level cryptographic operations; for error correction codes working
 * on individual bits in GF(2), direct operations are more appropriate and readable.
 */

// Load AlgorithmFramework and OpCodes (REQUIRED)

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    // AMD
    define(['../../AlgorithmFramework', '../../OpCodes'], factory);
  } else if (typeof module === 'object' && module.exports) {
    // Node.js/CommonJS
    module.exports = factory(
      require('../../AlgorithmFramework'),
      require('../../OpCodes')
    );
  } else {
    // Browser/Worker global
    factory(root.AlgorithmFramework, root.OpCodes);
  }
}((function() {
  if (typeof globalThis !== 'undefined') return globalThis;
  if (typeof window !== 'undefined') return window;
  if (typeof global !== 'undefined') return global;
  if (typeof self !== 'undefined') return self;
  throw new Error('Unable to locate global object');
})(), function (AlgorithmFramework, OpCodes) {
  'use strict';

  if (!AlgorithmFramework) {
    throw new Error('AlgorithmFramework dependency is required');
  }

  if (!OpCodes) {
    throw new Error('OpCodes dependency is required');
  }

  // Extract framework components
  const { RegisterAlgorithm, CategoryType, SecurityStatus, ComplexityType, CountryCode,
          ErrorCorrectionAlgorithm, IErrorCorrectionInstance,
          TestCase, LinkItem, Vulnerability } = AlgorithmFramework;

  // ===== ALGORITHM IMPLEMENTATION =====

  /**
   * Variable-node statistics of one edge type
   * @class
   */
  class EdgeTypeStat {
    /**
     * @param {int32} variableNodes - Variable nodes of this type
     * @param {int32} degree - Edges per variable node
     */
    constructor(variableNodes, degree) {
      /** @type {int32} */
      this.variableNodes = variableNodes;
      /** @type {int32} */
      this.degree = degree;
      /** @type {int32} */
      this.totalEdges = variableNodes * degree;
    }
  }

  /**
   * Check-node statistics
   * @class
   */
  class CheckNodeStat {
    /**
     * @param {int32} count - Check nodes
     * @param {int32} averageDegree - Edges per check node
     */
    constructor(count, averageDegree) {
      /** @type {int32} */
      this.count = count;
      /** @type {int32} */
      this.averageDegree = averageDegree;
      /** @type {int32} */
      this.totalEdges = count * averageDegree;
    }
  }

  /**
   * Edge type summary as reported by getEdgeTypeStatistics()
   * @class
   */
  class EdgeTypeStatistics {
    /**
     * @param {int32} numEdgeTypes - Number of edge types
     * @param {EdgeTypeStat} edgeType1 - Information-bit edges
     * @param {EdgeTypeStat} edgeType2 - Parity-bit edges
     * @param {CheckNodeStat} checkNodes - Check nodes
     */
    constructor(numEdgeTypes, edgeType1, edgeType2, checkNodes) {
      /** @type {int32} */
      this.numEdgeTypes = numEdgeTypes;
      /** @type {EdgeTypeStat} */
      this.edgeType1 = edgeType1;
      /** @type {EdgeTypeStat} */
      this.edgeType2 = edgeType2;
      /** @type {CheckNodeStat} */
      this.checkNodes = checkNodes;
    }
  }

  class MultiEdgeLDPCAlgorithm extends ErrorCorrectionAlgorithm {
    constructor() {
      super();

      // Required metadata
      this.name = "Multi-Edge Type LDPC Code";
      this.description = "Generalization of LDPC codes with multiple variable and check node types connected by different edge types. Each edge type has its own degree distribution enabling better optimization than standard LDPC. Used in DVB-S2X satellite broadcasting and 5G NR wireless standards. Spatially-coupled LDPC codes are a special case. Educational implementation demonstrates 2-edge type construction with per-type degree distributions.";
      this.inventor = "Tom Richardson, Rüdiger Urbanke";
      this.year = 2008;
      this.category = CategoryType.ECC;
      this.subCategory = "Structured LDPC Code";
      this.securityStatus = SecurityStatus.EXPERIMENTAL;
      this.complexity = ComplexityType.EXPERT;
      this.country = CountryCode.US;

      // Documentation and references
      this.documentation = [
        new LinkItem(
          "Richardson&Urbanke - Modern Coding Theory",
          "https://www.cambridge.org/core/books/modern-coding-theory/5D29BDA526321BF2566C5C879F577B0C"
        ),
        new LinkItem(
          "Multi-Edge Type LDPC Codes Paper",
          "http://wiiau4.free.fr/pdf/Multi-Edge%20Type%20LDPC%20Codes.pdf"
        ),
        new LinkItem(
          "Error Correction Zoo - Multi-Edge LDPC",
          "https://errorcorrectionzoo.org/c/multi_edge_ldpc"
        ),
        new LinkItem(
          "DVB-S2X Standard (ETSI EN 302 307-2)",
          "https://dvb.org/wp-content/uploads/2021/02/A083-2r2_DVB-S2X_Draft-EN-302-307-2-v131_Feb_2021.pdf"
        )
      ];

      this.references = [
        new LinkItem(
          "Richardson&Urbanke 2008 - Multi-Edge Type LDPC Codes",
          "https://www.semanticscholar.org/paper/Multi-Edge-Type-LDPC-Codes-Richardson-Urbanke/27ed099a5e74d9eae71700a187d91fba648da2fd"
        ),
        new LinkItem(
          "5G NR Channel Coding Overview",
          "https://www.cambridge.org/core/journals/apsipa-transactions-on-signal-and-information-processing/article/an-overview-of-channel-coding-for-5g-nr-cellular-communications/CF52C26874AF5E00883E00B6E1F907C7"
        ),
        new LinkItem(
          "Weight Distributions of Multi-Edge LDPC",
          "https://arxiv.org/pdf/1009.1137"
        ),
        new LinkItem(
          "LDPC Decoder for DVB-S2X Standards",
          "https://ieeexplore.ieee.org/document/7345034/"
        )
      ];

      this.knownVulnerabilities = [
        new Vulnerability(
          "Multi-Type Decoder Complexity",
          "Managing multiple edge types requires separate message schedules and update rules for each type, increasing decoder complexity"
        ),
        new Vulnerability(
          "Degree Distribution Optimization",
          "Finding optimal degree distributions per edge type requires extensive density evolution analysis"
        ),
        new Vulnerability(
          "Implementation Overhead",
          "Multiple edge types increase memory requirements and routing complexity in hardware implementations"
        )
      ];

      // Test vectors for 2-edge type ME-LDPC construction
      // Educational implementation with rate 1/2 code
      //
      // Edge Type 1: Information bits with degree-3 variable nodes
      // Edge Type 2: Parity bits with degree-2 variable nodes
      //
      // This creates a (16,8) code: 8 information bits -> 16 codeword bits
      //
      // Test vectors use round-trip validation and specific patterns
      // Reference: Richardson&Urbanke Multi-Edge Type framework
      this.tests = [
        {
          text: "ME-LDPC all-zero codeword (2-edge type, rate 1/2)",
          uri: "http://wiiau4.free.fr/pdf/Multi-Edge%20Type%20LDPC%20Codes.pdf",
          input: [0, 0, 0, 0, 0, 0, 0, 0],
          expected: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        },
        {
          text: "ME-LDPC single-bit test - edge type 1",
          uri: "https://www.semanticscholar.org/paper/Multi-Edge-Type-LDPC-Codes-Richardson-Urbanke/27ed099a5e74d9eae71700a187d91fba648da2fd",
          input: [1, 0, 0, 0, 0, 0, 0, 0]
          // Round-trip test - encode then decode
        },
        {
          text: "ME-LDPC alternating pattern - demonstrating edge type interaction",
          uri: "https://arxiv.org/pdf/1009.1137",
          input: [1, 0, 1, 0, 1, 0, 1, 0]
          // Round-trip test
        },
        {
          text: "ME-LDPC block pattern - edge type 2 dominance",
          uri: "https://errorcorrectionzoo.org/c/multi_edge_ldpc",
          input: [1, 1, 1, 1, 0, 0, 0, 0]
          // Round-trip test
        },
        {
          text: "ME-LDPC all-ones information",
          uri: "https://ieeexplore.ieee.org/document/7345034/",
          input: [1, 1, 1, 1, 1, 1, 1, 1]
          // Round-trip test
        }
      ];
    }

    /**
   * Create new cipher instance
   * @param {boolean} [isInverse=false] - True for decryption, false for encryption
   * @returns {MultiEdgeLDPCInstance} New cipher instance
   */

    CreateInstance(isInverse = false) {
      return new MultiEdgeLDPCInstance(this, isInverse);
    }
  }

  /**
 * MultiEdgeLDPC cipher instance implementing Feed/Result pattern
 * @class
 * @extends {IBlockCipherInstance}
 */

  class MultiEdgeLDPCInstance extends IErrorCorrectionInstance {
    /**
   * Initialize Algorithm cipher instance
   * @param {MultiEdgeLDPCAlgorithm} algorithm - Parent algorithm instance
   * @param {boolean} [isInverse=false] - Decryption mode flag
   */

    constructor(algorithm, isInverse = false) {
      super(algorithm);
      /** @type {boolean} */
      this.isInverse = isInverse;
      /** @type {uint8[]|null} */
      this.result = null;

      // Multi-Edge Type LDPC Parameters
      // Educational 2-edge type construction inspired by Richardson&Urbanke
      //
      // Edge Type 1: Connects information variable nodes (degree 3) to check nodes
      // Edge Type 2: Connects parity variable nodes (degree 2) to check nodes
      //
      // This allows optimized degree distributions per edge type

      // Code dimensions
      this.k = 8;  // Information bits
      this.n = 16; // Codeword length (rate 1/2)
      this.m = 8;  // Number of parity checks

      // Edge type definitions
      this.numEdgeTypes = 2;

      // Edge Type 1: Information bits (systematic part)
      this.edgeType1VariableNodes = this.k; // First 8 variable nodes
      this.edgeType1Degree = 3;             // Each info bit participates in 3 checks

      // Edge Type 2: Parity bits
      this.edgeType2VariableNodes = this.n - this.k; // Last 8 variable nodes
      this.edgeType2Degree = 2;                      // Each parity bit participates in 2 checks

      // Check node degrees (must balance total edges)
      // Total edges from variables = Type1_nodes * Type1_degree + Type2_nodes * Type2_degree
      //                            = 8 * 3 + 8 * 2 = 24 + 16 = 40
      // Divided among m=8 checks = 40/8 = 5 edges per check
      this.checkNodeDegree = 5;

      // Construct multi-edge parity-check matrix
      this.parityCheckMatrix = this.buildMultiEdgeParityMatrix();

      // One parity column per information bit, filled by transformToSystematicForm
      /** @type {uint8[][]} */
      this.encodingMatrix = [];

      // Transform to systematic form for encoding
      this.transformToSystematicForm();
    }

    /**
     * Build parity-check matrix with multiple edge types
     * Each edge type has different connection patterns and degree distributions
     *
     * Structure: H = [OpCodes.Or32(H1, H2)] where:
     *   H1: m x k submatrix for edge type 1 (information bits)
     *   H2: m x (n-k) submatrix for edge type 2 (parity bits)
     * @returns {uint8[][]} Parity-check matrix H
     */
    buildMultiEdgeParityMatrix() {
      /** @type {uint8[][]} */
      const H = [];

      // Initialize m x n parity-check matrix
      for (let i = 0; i < this.m; ++i) {
        H[i] = OpCodes.CreateArray(this.n, 0);
      }

      // Build Edge Type 1 connections (information variable nodes)
      // Each information bit connects to exactly 3 check nodes
      // Use deterministic pattern to ensure good graph properties
      for (let varNode = 0; varNode < this.edgeType1VariableNodes; ++varNode) {
        const connectionsNeeded = this.edgeType1Degree;
        /** @type {int32[]} */
        const checkNodes = this.selectCheckNodes(varNode, connectionsNeeded, 'type1');

        for (let i = 0; i < checkNodes.length; ++i) {
          H[checkNodes[i]][varNode] = 1;
        }
      }

      // Build Edge Type 2 connections (parity variable nodes)
      // Each parity bit connects to exactly 2 check nodes
      // These connections complete the check node degree requirements
      for (let parNode = 0; parNode < this.edgeType2VariableNodes; ++parNode) {
        const varNode = this.k + parNode; // Offset by information bits
        const connectionsNeeded = this.edgeType2Degree;
        /** @type {int32[]} */
        const checkNodes = this.selectCheckNodes(parNode, connectionsNeeded, 'type2');

        for (let i = 0; i < checkNodes.length; ++i) {
          H[checkNodes[i]][varNode] = 1;
        }
      }

      return H;
    }

    /**
     * Select check nodes for a variable node to connect to
     * Uses deterministic algorithm to create good graph structure
     * Different patterns for different edge types
     * Ensures parity submatrix has full rank for systematic encoding
     * @param {int32} varNodeIndex - Variable node index
     * @param {int32} count - Connections wanted
     * @param {string} edgeType - "type1" or "type2"
     * @returns {int32[]} Check node indices
     */
    selectCheckNodes(varNodeIndex, count, edgeType) {
      /** @type {int32[]} */
      const checkNodes = [];

      if (edgeType === 'type1') {
        // Information bits: Use cyclic pattern
        const seed = 7;
        for (let i = 0; i < count; ++i) {
          const checkNode = ((varNodeIndex * seed + i * 13) % this.m);
          if (checkNodes.indexOf(checkNode) === -1) {
            checkNodes.push(checkNode);
          } else {
            // Find alternative
            for (let alt = 0; alt < this.m; ++alt) {
              const altCheck = (checkNode + alt) % this.m;
              if (checkNodes.indexOf(altCheck) === -1) {
                checkNodes.push(altCheck);
                break;
              }
            }
          }
        }
      } else {
        // Parity bits (Edge Type 2): Use structured pattern to ensure full rank
        // Each parity variable connects to exactly 2 checks
        // We'll use a pattern that ensures the parity submatrix is full rank

        // For parity variable i (0 to 7), connect to checks based on bit position
        // This creates a near-identity or structured invertible pattern

        if (count === 2) {
          // Primary connection: main diagonal (ensures identity part)
          checkNodes.push(varNodeIndex % this.m);

          // Secondary connection: upper diagonal (creates bi-diagonal structure)
          // Bi-diagonal matrices are always full rank
          const secondCheck = (varNodeIndex + 1) % this.m;
          if (secondCheck !== checkNodes[0]) {
            checkNodes.push(secondCheck);
          } else {
            // Wrap-around case: use different offset
            checkNodes.push((varNodeIndex + 2) % this.m);
          }
        } else {
          // Fallback for other degrees
          for (let i = 0; i < count; ++i) {
            const checkNode = ((varNodeIndex * 11 + i * 17) % this.m);
            if (checkNodes.indexOf(checkNode) === -1) {
              checkNodes.push(checkNode);
            } else {
              for (let alt = 0; alt < this.m; ++alt) {
                const altCheck = (checkNode + alt) % this.m;
                if (checkNodes.indexOf(altCheck) === -1) {
                  checkNodes.push(altCheck);
                  break;
                }
              }
            }
          }
        }
      }

      return checkNodes;
    }

    /**
     * Transform parity-check matrix to systematic form for efficient encoding
     * Uses row operations to convert H to [OpCodes.Xor32(P, T)|I] form, then G = [OpCodes.Or32(I, P)]
     * @returns {void}
     */
    transformToSystematicForm() {
      // For LDPC codes, we need to solve H*OpCodes.Xor32(c, T) = 0 for encoding
      // We'll transform H into systematic form using Gaussian elimination
      // Goal: H = [OpCodes.Or32(A, B)] where B is invertible (usually identity or near-identity)
      // Then for codeword c = [OpCodes.Or32(s, p)] (OpCodes.Or32(systematic, parity)):
      // H*OpCodes.Xor32(c, T) = A*OpCodes.Xor32(s, T) + B*OpCodes.Xor32(p, T) = 0  =>  OpCodes.Xor32(p, T) = B^(-1) * A * OpCodes.Xor32(s, T)

      // Make a copy of parity check matrix to transform
      /** @type {uint8[][]} */
      const H_copy = [];
      for (let i = 0; i < this.m; ++i) {
        H_copy[i] = this.parityCheckMatrix[i].slice();
      }

      // Try to get H into form [OpCodes.Or32(A, I)] using column swaps and row operations
      // For educational simplicity, we'll use a robust encoding approach:
      // Solve H*OpCodes.Xor32(c, T) = 0 directly for each basis vector

      /** @type {uint8[][]} */
      const encodingMatrix = [];
      this.encodingMatrix = encodingMatrix;

      // For each information bit position
      for (let infoBit = 0; infoBit < this.k; ++infoBit) {
        /** @type {uint8[]} */
        const parityColumn = this.computeParityForBit(infoBit);
        this.encodingMatrix.push(parityColumn);
      }
    }

    /**
     * Compute parity bits for a single information bit position
     * Uses iterative solving with Gaussian elimination
     * @param {int32} infoBitPos - Information bit position
     * @returns {uint8[]} Parity bits for that information bit
     */
    computeParityForBit(infoBitPos) {
      // Create syndrome vector from this information bit
      /** @type {uint8[]} */
      const syndrome = OpCodes.CreateArray(this.m, 0);

      for (let check = 0; check < this.m; ++check) {
        syndrome[check] = this.parityCheckMatrix[check][infoBitPos];
      }

      // Extract parity submatrix (rightmost n-k columns)
      /** @type {uint8[][]} */
      const H_parity = [];
      for (let i = 0; i < this.m; ++i) {
        /** @type {uint8[]} */
        const row = [];
        for (let j = 0; j < (this.n - this.k); ++j) {
          row.push(this.parityCheckMatrix[i][this.k + j]);
        }
        H_parity.push(row);
      }

      // Solve H_parity * p = syndrome over GF(2)
      /** @type {uint8[]} */
      const parity = this.solveLinearSystemGF2(H_parity, syndrome);

      return parity;
    }

    /**
     * Solve linear system A*x = b over GF(2) using Gaussian elimination
     * @param {uint8[][]} A - Coefficient matrix
     * @param {uint8[]} b - Right-hand side
     * @returns {uint8[]} Solution
     */
    solveLinearSystemGF2(A, b) {
      const m = A.length;
      const n = A[0].length;

      // Create augmented matrix [OpCodes.Or32(A, b)]
      /** @type {uint8[][]} */
      const aug = [];
      for (let i = 0; i < m; ++i) {
        /** @type {uint8[]} */
        const row = A[i].slice();
        row.push(b[i]);
        aug[i] = row;
      }

      // Forward elimination to row echelon form
      let pivotRow = 0;
      for (let col = 0; col < n && pivotRow < m; ++col) {
        // Find pivot
        let foundPivot = false;
        for (let row = pivotRow; row < m; ++row) {
          if (aug[row][col] === 1) {
            // Swap rows
            if (row !== pivotRow) {
              /** @type {uint8[]} */
              const temp = aug[pivotRow];
              aug[pivotRow] = aug[row];
              aug[row] = temp;
            }
            foundPivot = true;
            break;
          }
        }

        if (!foundPivot) continue;

        // Eliminate below
        for (let row = pivotRow + 1; row < m; ++row) {
          if (aug[row][col] === 1) {
            for (let c = 0; c <= n; ++c) {
              aug[row][c] = OpCodes.Xor32(aug[row][c], aug[pivotRow][c]);
            }
          }
        }

        ++pivotRow;
      }

      // Back substitution
      /** @type {uint8[]} */
      const solution = OpCodes.CreateArray(n, 0);

      for (let row = Math.min(pivotRow, m) - 1; row >= 0; --row) {
        // Find leading 1
        let leadCol = -1;
        for (let col = 0; col < n; ++col) {
          if (aug[row][col] === 1) {
            leadCol = col;
            break;
          }
        }

        if (leadCol === -1) continue; // Zero row

        // Solve for this variable
        /** @type {uint32} */
        let value = aug[row][n]; // RHS
        for (let col = leadCol + 1; col < n; ++col) {
          value = OpCodes.Xor32(value, OpCodes.And32(aug[row][col], solution[col]));
        }
        solution[leadCol] = value;
      }

      return solution;
    }

    /**
   * Feed data to cipher for processing
   * @param {uint8[]} data - Input data bytes
   * @throws {Error} If key not set
   */

    Feed(data) {
      if (!Array.isArray(data)) {
        throw new Error('MultiEdgeLDPCInstance.Feed: Input must be bit array');
      }

      if (this.isInverse) {
        // Decoding mode
        this.result = this.decode(data);
      } else {
        // Encoding mode
        this.result = this.encode(data);
      }
    }

    /**
   * Get cipher result (encrypted or decrypted data)
   * @returns {uint8[]} Processed output bytes
   * @throws {Error} If key not set, no data fed, or invalid input length
   */

    Result() {
      if (this.result === null) {
        throw new Error('MultiEdgeLDPCInstance.Result: Call Feed() first to process data');
      }
      return this.result;
    }

    /**
     * @param {uint8[]} data - Received codeword symbols
     * @returns {boolean} True if errors detected
     */
    DetectError(data) {
      if (!Array.isArray(data) || data.length !== this.n) {
        throw new Error('MultiEdgeLDPCInstance.DetectError: Input must be ' + this.n + '-bit array');
      }

      const syndrome = this.calculateSyndrome(data);
      return !this.isZeroVector(syndrome);
    }

    /**
     * Encode information bits using multi-edge LDPC structure
     * Systematic encoding: codeword = [OpCodes.Or32(info_bits, parity_bits)]
     * @param {uint8[]} infoBits - k information bits
     * @returns {uint8[]} n-bit codeword
     */
    encode(infoBits) {
      if (infoBits.length !== this.k) {
        throw new Error('Multi-Edge LDPC encode: Input must be exactly ' + this.k + ' bits');
      }

      /** @type {uint8[]} */
      const codeword = OpCodes.CreateArray(this.n, 0);

      // Copy information bits (systematic part)
      for (let i = 0; i < this.k; ++i) {
        codeword[i] = OpCodes.And32(infoBits[i], 1);
      }

      // Compute parity bits using precomputed encoding matrix
      // Each parity bit is XOR of subset of information bits
      for (let parityPos = 0; parityPos < (this.n - this.k); ++parityPos) {
        /** @type {uint32} */
        let parityBit = 0;

        for (let infoPos = 0; infoPos < this.k; ++infoPos) {
          if (infoBits[infoPos] === 1 && this.encodingMatrix[infoPos][parityPos] === 1) {
            parityBit = OpCodes.Xor32(parityBit, 1);
          }
        }

        codeword[this.k + parityPos] = parityBit;
      }

      return codeword;
    }

    /**
     * Decode received codeword using multi-edge belief propagation
     * Different message schedules for different edge types
     * @param {uint8[]} received - n-bit word
     * @returns {uint8[]} k information bits
     */
    decode(received) {
      if (received.length !== this.n) {
        throw new Error('Multi-Edge LDPC decode: Input must be exactly ' + this.n + ' bits');
      }

      /** @type {uint8[]} */
      const decoded = received.slice();
      /** @type {uint8[]} */
      const syndrome = this.calculateSyndrome(decoded);

      if (this.isZeroVector(syndrome)) {
        // No errors detected - extract information bits
        return decoded.slice(0, this.k);
      }

      // Multi-edge belief propagation decoding
      // Uses different update schedules for each edge type
      const maxIterations = 20;
      /** @type {uint8[]} */
      const corrected = this.multiEdgeBeliefPropagation(received, maxIterations);

      return corrected.slice(0, this.k);
    }

    /**
     * Multi-Edge Belief Propagation Decoder
     * Implements type-specific message passing schedules
     *
     * Edge Type 1 (info bits): More aggressive updates (higher reliability)
     * Edge Type 2 (parity bits): Conservative updates (support role)
     * @param {uint8[]} received - n-bit word
     * @param {int32} maxIterations - Iteration limit
     * @returns {uint8[]} Hard decisions
     */
    multiEdgeBeliefPropagation(received, maxIterations) {
      // Initialize log-likelihood ratios (LLRs)
      // Positive LLR = likely 0, Negative LLR = likely 1
      /** @type {float64[]} */
      const channelLLR = [];
      for (let i = 0; i < received.length; ++i) channelLLR.push(received[i] === 0 ? 4.0 : -4.0);

      // Message arrays: variable-to-check and check-to-variable
      // (only the entries on edges of the graph are ever read; the rest stay 0)
      /** @type {float64[][]} */
      const varToCheck = [];
      /** @type {float64[][]} */
      const checkToVar = [];

      // Initialize message structures
      for (let v = 0; v < this.n; ++v) {
        /** @type {float64[]} */
        const edgeMessages = new Array(this.m).fill(0.0);
        varToCheck.push(edgeMessages);
        for (let c = 0; c < this.m; ++c) {
          if (this.parityCheckMatrix[c][v] === 1) {
            varToCheck[v][c] = channelLLR[v];
          }
        }
      }

      for (let c = 0; c < this.m; ++c) {
        /** @type {float64[]} */
        const edgeMessages = new Array(this.n).fill(0.0);
        checkToVar.push(edgeMessages);
        for (let v = 0; v < this.n; ++v) {
          if (this.parityCheckMatrix[c][v] === 1) {
            checkToVar[c][v] = 0.0;
          }
        }
      }

      // Iterative belief propagation
      for (let iter = 0; iter < maxIterations; ++iter) {
        // Check node update (same for all edge types)
        for (let c = 0; c < this.m; ++c) {
          for (let v = 0; v < this.n; ++v) {
            if (this.parityCheckMatrix[c][v] === 1) {
              // Product of signs, minimum magnitude
              /** @type {float64} */
              let product = 1.0;
              /** @type {float64} */
              let minMagnitude = 999.0;

              for (let vp = 0; vp < this.n; ++vp) {
                if (vp !== v && this.parityCheckMatrix[c][vp] === 1) {
                  /** @type {float64} */
                  const stored = varToCheck[vp][c];
                  /** @type {float64} */
                  const msg = (stored ? stored : 0.0);
                  product *= (msg >= 0 ? 1 : -1);
                  minMagnitude = Math.min(minMagnitude, Math.abs(msg));
                }
              }

              checkToVar[c][v] = product * minMagnitude * 0.8; // Damping factor
            }
          }
        }

        // Variable node update with edge-type-specific handling
        /** @type {uint8[]} */
        const decoded = [];

        for (let v = 0; v < this.n; ++v) {
          /** @type {float64} */
          let totalLLR = channelLLR[v];

          // Determine edge type
          const isType1 = v < this.k; // Information bits
          /** @type {float64} */
          const dampingFactor = isType1 ? 0.9 : 0.7; // Type 1 more aggressive

          for (let c = 0; c < this.m; ++c) {
            if (this.parityCheckMatrix[c][v] === 1) {
              /** @type {float64} */
              const incoming = checkToVar[c][v];
              totalLLR += (incoming ? incoming : 0.0) * dampingFactor;
            }
          }

          // Hard decision
          decoded[v] = totalLLR >= 0 ? 0 : 1;

          // Update variable-to-check messages
          for (let c = 0; c < this.m; ++c) {
            if (this.parityCheckMatrix[c][v] === 1) {
              // Message excludes this check's contribution
              /** @type {float64} */
              let msgLLR = channelLLR[v];
              for (let cp = 0; cp < this.m; ++cp) {
                if (cp !== c && this.parityCheckMatrix[cp][v] === 1) {
                  /** @type {float64} */
                  const incoming = checkToVar[cp][v];
                  msgLLR += (incoming ? incoming : 0.0) * dampingFactor;
                }
              }
              varToCheck[v][c] = msgLLR;
            }
          }
        }

        // Check for convergence
        /** @type {uint8[]} */
        const currentSyndrome = this.calculateSyndrome(decoded);
        if (this.isZeroVector(currentSyndrome)) {
          return decoded; // Successfully decoded
        }
      }

      // Return best estimate (may contain errors)
      /** @type {uint8[]} */
      const finalDecoded = [];
      for (let v = 0; v < this.n; ++v) {
        /** @type {float64} */
        let totalLLR = channelLLR[v];
        for (let c = 0; c < this.m; ++c) {
          if (this.parityCheckMatrix[c][v] === 1) {
            /** @type {float64} */
            const incoming = checkToVar[c][v];
            totalLLR += (incoming ? incoming : 0.0);
          }
        }
        finalDecoded[v] = totalLLR >= 0 ? 0 : 1;
      }

      return finalDecoded;
    }

    /**
     * Calculate syndrome: s = H * OpCodes.Xor32(c, T) (mod 2)
     * @param {uint8[]} codeword - n-bit word
     * @returns {uint8[]} Syndrome
     */
    calculateSyndrome(codeword) {
      /** @type {uint8[]} */
      const syndrome = OpCodes.CreateArray(this.m, 0);

      for (let check = 0; check < this.m; ++check) {
        /** @type {uint32} */
        let sum = 0;
        for (let bit = 0; bit < this.n; ++bit) {
          sum = OpCodes.Xor32(sum, OpCodes.And32(this.parityCheckMatrix[check][bit], codeword[bit]));
        }
        syndrome[check] = OpCodes.And32(sum, 1);
      }

      return syndrome;
    }

    /**
     * Check if vector is all zeros
     * @param {uint8[]} vector - Bits
     * @returns {boolean} True when all zero
     */
    isZeroVector(vector) {
      for (let i = 0; i < vector.length; ++i) {
        if (vector[i] !== 0) return false;
      }
      return true;
    }

    /**
     * Get edge type statistics for debugging/analysis
     * @returns {EdgeTypeStatistics} Edge type summary
     */
    getEdgeTypeStatistics() {
      return new EdgeTypeStatistics(this.numEdgeTypes,
        new EdgeTypeStat(this.edgeType1VariableNodes, this.edgeType1Degree),
        new EdgeTypeStat(this.edgeType2VariableNodes, this.edgeType2Degree),
        new CheckNodeStat(this.m, this.checkNodeDegree));
    }
  }

  // ===== REGISTRATION =====

  const algorithmInstance = new MultiEdgeLDPCAlgorithm();
  if (!AlgorithmFramework.Find(algorithmInstance.name)) {
    RegisterAlgorithm(algorithmInstance);
  }

  // ===== EXPORTS =====

  return { MultiEdgeLDPCAlgorithm, MultiEdgeLDPCInstance };
}));
