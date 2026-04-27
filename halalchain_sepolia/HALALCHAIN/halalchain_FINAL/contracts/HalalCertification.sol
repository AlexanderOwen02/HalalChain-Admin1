// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * HalalCertification
 *
 * Stores a binding commitment per certification:
 *   contentHash        = sha256(productCode|manufacturer|issuedAt|expiredAt)  (off-chain)
 *   metadataCommitment = keccak256(abi.encodePacked(manufacturer,issuedAt,expiredAt))  (on-chain)
 *
 * productLatestHash tracks the most-recent approved hash per product code.
 * verifyProductHash validates both existence and product-code ownership.
 */
contract HalalCertification {

    address public owner;
    mapping(address => bool)       public  authorizedWriters;
    mapping(bytes32 => bool)       private hashExists;
    mapping(bytes32 => HashRecord) private records;
    mapping(string  => bytes32[])  private productHashes;
    mapping(string  => bytes32)    public  productLatestHash;

    uint256 public totalStored;

    struct HashRecord {
        string  productCode;
        bytes32 metadataCommitment;
        address storedBy;
        uint256 storedAt;
        uint256 version;
    }

    event HashStored(
        bytes32 indexed hash,
        string          productCode,
        bytes32         metadataCommitment,
        uint256         version,
        uint256         timestamp
    );
    event WriterAuthorized(address indexed account);
    event WriterDeauthorized(address indexed account);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }
    modifier onlyAuthorized() {
        require(
            msg.sender == owner || authorizedWriters[msg.sender],
            "Not authorized to store hash"
        );
        _;
    }

    constructor() {
        owner = msg.sender;
        authorizedWriters[msg.sender] = true;
        emit WriterAuthorized(msg.sender);
    }

    function authorizeWriter(address _writer) external onlyOwner {
        require(_writer != address(0), "Invalid address");
        authorizedWriters[_writer] = true;
        emit WriterAuthorized(_writer);
    }

    function deauthorizeWriter(address _writer) external onlyOwner {
        authorizedWriters[_writer] = false;
        emit WriterDeauthorized(_writer);
    }

    /**
     * @param _hash               SHA-256 content hash computed off-chain.
     * @param _productCode        HalalChain product code (e.g. "HL-2025-000001").
     * @param _metadataCommitment keccak256(abi.encodePacked(manufacturer, issuedAt, expiredAt)).
     *                            Binds key metadata on-chain without storing raw strings.
     */
    function storeHash(
        bytes32         _hash,
        string calldata _productCode,
        bytes32         _metadataCommitment
    ) external onlyAuthorized {
        require(_hash               != bytes32(0), "Invalid hash");
        require(!hashExists[_hash],                "Hash already stored");
        require(bytes(_productCode).length > 0,   "Product code required");
        require(_metadataCommitment != bytes32(0), "Metadata commitment required");

        uint256 version = productHashes[_productCode].length + 1;

        hashExists[_hash] = true;
        records[_hash] = HashRecord({
            productCode:        _productCode,
            metadataCommitment: _metadataCommitment,
            storedBy:           msg.sender,
            storedAt:           block.timestamp,
            version:            version
        });
        productHashes[_productCode].push(_hash);
        productLatestHash[_productCode] = _hash;
        totalStored++;

        emit HashStored(_hash, _productCode, _metadataCommitment, version, block.timestamp);
    }

    /**
     * Verify that _hash exists AND belongs to _productCode.
     * Returns valid=false for an unknown hash or a hash registered under a different product.
     */
    function verifyProductHash(bytes32 _hash, string calldata _productCode)
        external
        view
        returns (
            bool    valid,
            uint256 storedAt,
            uint256 version,
            bytes32 metadataCommitment
        )
    {
        if (!hashExists[_hash]) {
            return (false, 0, 0, bytes32(0));
        }
        HashRecord memory r = records[_hash];
        if (keccak256(bytes(r.productCode)) != keccak256(bytes(_productCode))) {
            return (false, 0, 0, bytes32(0));
        }
        return (true, r.storedAt, r.version, r.metadataCommitment);
    }

    function verifyHash(bytes32 _hash)
        external
        view
        returns (bool valid, string memory productCode, uint256 storedAt, uint256 version)
    {
        valid = hashExists[_hash];
        if (valid) {
            HashRecord memory r = records[_hash];
            productCode = r.productCode;
            storedAt    = r.storedAt;
            version     = r.version;
        }
    }

    function checkHash(bytes32 _hash) external view returns (bool) {
        return hashExists[_hash];
    }

    function getProductHashes(string calldata _productCode)
        external view returns (bytes32[] memory)
    {
        return productHashes[_productCode];
    }

    function getRecord(bytes32 _hash)
        external view
        returns (
            string  memory productCode,
            address        storedBy,
            uint256        storedAt,
            uint256        version,
            bytes32        metadataCommitment
        )
    {
        require(hashExists[_hash], "Hash not found");
        HashRecord memory r = records[_hash];
        return (r.productCode, r.storedBy, r.storedAt, r.version, r.metadataCommitment);
    }

    function transferOwnership(address _newOwner) external onlyOwner {
        require(_newOwner != address(0), "Zero address");
        emit OwnershipTransferred(owner, _newOwner);
        owner = _newOwner;
    }
}
